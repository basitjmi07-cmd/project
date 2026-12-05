// ============================================================================
// Supabase Configuration
// Replace these placeholders with your Supabase Project URL and Anon Key
// found in: Supabase Dashboard -> Project Settings -> API
// ============================================================================
const SUPABASE_URL = 'https://hdxdfosnbbxbtmzqlmir.supabase.co';
const SUPABASE_ANON_KEY = 'sb_publishable_GzctXf9Uc_AjwrR8qDAYtA_jsuF15hz';

const TABLE_NAME = 'members';

// DOM Elements
const connectionBadge = document.getElementById('connection-badge');
const connectionText = document.getElementById('connection-text');
const setupBanner = document.getElementById('setup-banner');

const registrationForm = document.getElementById('registration-form');
const submitBtn = document.getElementById('submit-btn');
const formFeedback = document.getElementById('form-feedback');

const batchFilter = document.getElementById('batch-filter');
const refreshBtn = document.getElementById('refresh-btn');
const memberCount = document.getElementById('member-count');
const tableFeedback = document.getElementById('table-feedback');
const membersTbody = document.getElementById('members-tbody');

// Edit Modal Elements
const editModal = document.getElementById('edit-modal');
const editForm = document.getElementById('edit-form');
const editFeedback = document.getElementById('edit-feedback');
const saveEditBtn = document.getElementById('save-edit-btn');
const closeEditModalBtn = document.getElementById('close-edit-modal');
const cancelEditBtn = document.getElementById('cancel-edit-btn');

// Delete Modal Elements
const deleteModal = document.getElementById('delete-modal');
const deleteMemberName = document.getElementById('delete-member-name');
const confirmDeleteBtn = document.getElementById('confirm-delete-btn');
const closeDeleteModalBtn = document.getElementById('close-delete-modal');
const cancelDeleteBtn = document.getElementById('cancel-delete-btn');

// Application State
let supabaseClient = null;
let cachedMembers = [];
let pendingDeleteId = null;
let feedbackTimer = null;

/**
 * Checks whether Supabase credentials have been configured.
 */
function hasValidCredentials() {
    const isUrlPlaceholder =
        !SUPABASE_URL ||
        SUPABASE_URL === 'YOUR_SUPABASE_URL' ||
        !SUPABASE_URL.startsWith('http');
    const isKeyPlaceholder =
        !SUPABASE_ANON_KEY || SUPABASE_ANON_KEY === 'YOUR_SUPABASE_ANON_KEY';

    return !isUrlPlaceholder && !isKeyPlaceholder;
}

/**
 * Updates the header connection status indicator.
 */
function setConnectionStatus(state, message) {
    connectionBadge.className = `connection-badge status-${state}`;
    connectionText.textContent = message;
}

/**
 * Shows an inline feedback message in a target alert element.
 */
function showFeedback(element, message, type = 'success', autoHideMs = 4500) {
    element.textContent = message;
    element.className = `feedback ${type}`;

    if (element === tableFeedback && feedbackTimer) {
        clearTimeout(feedbackTimer);
    }

    if (autoHideMs > 0) {
        const timer = setTimeout(() => {
            element.classList.add('hidden');
        }, autoHideMs);

        if (element === tableFeedback) {
            feedbackTimer = timer;
        }
    }
}

function hideFeedback(element) {
    element.textContent = '';
    element.className = 'feedback hidden';
}

/**
 * Validates and extracts member payload from form fields.
 */
function extractMemberPayload(fields) {
    const fullName = fields.fullName.value.trim();
    const phoneNumber = fields.phoneNumber.value.trim();
    const ageValue = Number(fields.age.value);
    const weightRaw = fields.weightKg.value.trim();
    const fitnessGoal = fields.fitnessGoal.value;
    const membershipPlan = fields.membershipPlan.value;
    const preferredBatch = fields.preferredBatch.value;

    // Clear previous error styling
    Object.values(fields).forEach((el) => el.classList.remove('input-error'));

    if (!fullName) {
        fields.fullName.classList.add('input-error');
        return { error: 'Please enter the member’s full name.' };
    }

    if (!phoneNumber) {
        fields.phoneNumber.classList.add('input-error');
        return { error: 'Please enter a valid phone number.' };
    }

    if (!Number.isInteger(ageValue) || ageValue < 12 || ageValue > 120) {
        fields.age.classList.add('input-error');
        return { error: 'Please enter an age between 12 and 120.' };
    }

    let weightKg = null;
    if (weightRaw !== '') {
        const parsedWeight = Number(weightRaw);
        if (Number.isNaN(parsedWeight) || parsedWeight <= 0 || parsedWeight > 500) {
            fields.weightKg.classList.add('input-error');
            return { error: 'Weight must be a positive number up to 500 kg.' };
        }
        weightKg = Number(parsedWeight.toFixed(2));
    }

    if (!fitnessGoal) {
        fields.fitnessGoal.classList.add('input-error');
        return { error: 'Please select a fitness goal.' };
    }

    if (!membershipPlan) {
        fields.membershipPlan.classList.add('input-error');
        return { error: 'Please select a membership plan.' };
    }

    if (!preferredBatch) {
        fields.preferredBatch.classList.add('input-error');
        return { error: 'Please select a preferred batch.' };
    }

    return {
        data: {
            full_name: fullName,
            phone_number: phoneNumber,
            age: ageValue,
            weight_kg: weightKg,
            fitness_goal: fitnessGoal,
            membership_plan: membershipPlan,
            preferred_batch: preferredBatch,
        },
    };
}

/**
 * Formats ISO date string for compact display.
 */
function formatDate(isoString) {
    if (!isoString) return '';
    const date = new Date(isoString);
    if (Number.isNaN(date.getTime())) return '';
    return date.toLocaleDateString(undefined, {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
}

/**
 * Renders a single informational row (loading, empty, or error state).
 */
function renderStateRow(message) {
    membersTbody.innerHTML = '';
    const row = document.createElement('tr');
    row.className = 'state-row';

    const cell = document.createElement('td');
    cell.colSpan = 7;
    cell.textContent = message;

    row.appendChild(cell);
    membersTbody.appendChild(row);
}

/**
 * Builds and renders the members table rows safely using DOM APIs.
 */
function renderMembers(members) {
    cachedMembers = members;
    memberCount.textContent = String(members.length);

    if (members.length === 0) {
        const selectedBatch = batchFilter.value;
        const emptyMessage =
            selectedBatch === 'All'
                ? 'No members registered yet. Add your first member using the form.'
                : `No members found in the ${selectedBatch} batch.`;
        renderStateRow(emptyMessage);
        return;
    }

    membersTbody.innerHTML = '';
    const fragment = document.createDocumentFragment();

    members.forEach((member) => {
        const tr = document.createElement('tr');

        // Member (Name + Phone + Joined date)
        const tdMember = document.createElement('td');
        const memberCell = document.createElement('div');
        memberCell.className = 'member-cell';

        const nameEl = document.createElement('span');
        nameEl.className = 'member-name';
        nameEl.textContent = member.full_name;

        const phoneEl = document.createElement('span');
        phoneEl.className = 'member-phone';
        phoneEl.textContent = member.phone_number;

        const joinedDate = formatDate(member.created_at);
        memberCell.append(nameEl, phoneEl);

        if (joinedDate) {
            const metaEl = document.createElement('span');
            metaEl.className = 'member-meta';
            metaEl.textContent = `Joined ${joinedDate}`;
            memberCell.appendChild(metaEl);
        }

        tdMember.appendChild(memberCell);

        // Age
        const tdAge = document.createElement('td');
        tdAge.textContent = `${member.age} yrs`;

        // Weight
        const tdWeight = document.createElement('td');
        tdWeight.textContent =
            member.weight_kg !== null && member.weight_kg !== undefined
                ? `${member.weight_kg} kg`
                : '—';

        // Goal
        const tdGoal = document.createElement('td');
        const goalBadge = document.createElement('span');
        goalBadge.className = 'badge badge-goal';
        goalBadge.textContent = member.fitness_goal;
        tdGoal.appendChild(goalBadge);

        // Plan
        const tdPlan = document.createElement('td');
        tdPlan.textContent = member.membership_plan;

        // Batch
        const tdBatch = document.createElement('td');
        const batchBadge = document.createElement('span');
        const isMorning = member.preferred_batch.startsWith('Morning');
        batchBadge.className = `badge ${isMorning ? 'badge-batch-morning' : 'badge-batch-evening'}`;
        batchBadge.textContent = member.preferred_batch;
        tdBatch.appendChild(batchBadge);

        // Actions (Edit + Delete)
        const tdActions = document.createElement('td');
        tdActions.className = 'col-actions';

        const actionsWrap = document.createElement('div');
        actionsWrap.className = 'row-actions';

        const editBtn = document.createElement('button');
        editBtn.type = 'button';
        editBtn.className = 'btn btn-ghost btn-sm';
        editBtn.textContent = 'Edit';
        editBtn.setAttribute('aria-label', `Edit ${member.full_name}`);
        editBtn.addEventListener('click', () => openEditModal(member));

        const deleteBtn = document.createElement('button');
        deleteBtn.type = 'button';
        deleteBtn.className = 'btn btn-danger-ghost btn-sm';
        deleteBtn.textContent = 'Delete';
        deleteBtn.setAttribute('aria-label', `Delete ${member.full_name}`);
        deleteBtn.addEventListener('click', () => openDeleteModal(member));

        actionsWrap.append(editBtn, deleteBtn);
        tdActions.appendChild(actionsWrap);

        tr.append(tdMember, tdAge, tdWeight, tdGoal, tdPlan, tdBatch, tdActions);
        fragment.appendChild(tr);
    });

    membersTbody.appendChild(fragment);
}

/**
 * READ: Fetches all members from Supabase, sorted newest first, filtered by batch.
 */
async function fetchMembers() {
    if (!supabaseClient) {
        memberCount.textContent = '0';
        renderStateRow('Configure Supabase credentials in script.js to load members.');
        return;
    }

    renderStateRow('Loading members...');

    let query = supabaseClient
        .from(TABLE_NAME)
        .select('*')
        .order('created_at', { ascending: false });

    const selectedBatch = batchFilter.value;
    if (selectedBatch !== 'All') {
        query = query.eq('preferred_batch', selectedBatch);
    }

    const { data, error } = await query;

    if (error) {
        console.error('Error fetching members:', error);
        setConnectionStatus('error', 'Connection error');
        renderStateRow('Unable to load members. Check your Supabase table and RLS policies.');
        showFeedback(tableFeedback, `Failed to fetch members: ${error.message}`, 'error', 6000);
        return;
    }

    setConnectionStatus('connected', 'Connected');
    renderMembers(data || []);
}

/**
 * CREATE: Inserts a new member into Supabase on form submit.
 */
async function handleCreateMember(event) {
    event.preventDefault();
    hideFeedback(formFeedback);

    if (!supabaseClient) {
        showFeedback(
            formFeedback,
            'Supabase is not configured yet. Update SUPABASE_URL and SUPABASE_ANON_KEY in script.js.',
            'error',
            0
        );
        return;
    }

    const fields = {
        fullName: document.getElementById('full-name'),
        phoneNumber: document.getElementById('phone-number'),
        age: document.getElementById('age'),
        weightKg: document.getElementById('weight-kg'),
        fitnessGoal: document.getElementById('fitness-goal'),
        membershipPlan: document.getElementById('membership-plan'),
        preferredBatch: document.getElementById('preferred-batch'),
    };

    const { data: payload, error: validationError } = extractMemberPayload(fields);
    if (validationError) {
        showFeedback(formFeedback, validationError, 'error', 0);
        return;
    }

    submitBtn.disabled = true;
    submitBtn.querySelector('.btn-label').textContent = 'Registering...';

    const { data, error } = await supabaseClient
        .from(TABLE_NAME)
        .insert([payload])
        .select()
        .single();

    submitBtn.disabled = false;
    submitBtn.querySelector('.btn-label').textContent = 'Register Member';

    if (error) {
        console.error('Error inserting member:', error);
        showFeedback(formFeedback, `Registration failed: ${error.message}`, 'error', 0);
        return;
    }

    registrationForm.reset();
    showFeedback(
        formFeedback,
        `${data.full_name} has been registered for ${data.preferred_batch}.`,
        'success'
    );

    // If a different batch filter is active, reset to All so the new member is visible immediately
    if (batchFilter.value !== 'All' && batchFilter.value !== data.preferred_batch) {
        batchFilter.value = 'All';
    }

    await fetchMembers();
}

/**
 * Opens the edit modal populated with the selected member's data.
 */
function openEditModal(member) {
    hideFeedback(editFeedback);
    document.getElementById('edit-member-id').value = member.id;
    document.getElementById('edit-full-name').value = member.full_name;
    document.getElementById('edit-phone-number').value = member.phone_number;
    document.getElementById('edit-age').value = member.age;
    document.getElementById('edit-weight-kg').value =
        member.weight_kg !== null && member.weight_kg !== undefined ? member.weight_kg : '';
    document.getElementById('edit-fitness-goal').value = member.fitness_goal;
    document.getElementById('edit-membership-plan').value = member.membership_plan;
    document.getElementById('edit-preferred-batch').value = member.preferred_batch;

    editModal.showModal();
}

function closeEditModal() {
    editModal.close();
}

/**
 * UPDATE: Saves edited member details to Supabase.
 */
async function handleUpdateMember(event) {
    event.preventDefault();
    hideFeedback(editFeedback);

    if (!supabaseClient) return;

    const id = document.getElementById('edit-member-id').value;
    const fields = {
        fullName: document.getElementById('edit-full-name'),
        phoneNumber: document.getElementById('edit-phone-number'),
        age: document.getElementById('edit-age'),
        weightKg: document.getElementById('edit-weight-kg'),
        fitnessGoal: document.getElementById('edit-fitness-goal'),
        membershipPlan: document.getElementById('edit-membership-plan'),
        preferredBatch: document.getElementById('edit-preferred-batch'),
    };

    const { data: payload, error: validationError } = extractMemberPayload(fields);
    if (validationError) {
        showFeedback(editFeedback, validationError, 'error', 0);
        return;
    }

    saveEditBtn.disabled = true;
    saveEditBtn.textContent = 'Saving...';

    const { data, error } = await supabaseClient
        .from(TABLE_NAME)
        .update(payload)
        .eq('id', id)
        .select()
        .single();

    saveEditBtn.disabled = false;
    saveEditBtn.textContent = 'Save Changes';

    if (error) {
        console.error('Error updating member:', error);
        showFeedback(editFeedback, `Update failed: ${error.message}`, 'error', 0);
        return;
    }

    closeEditModal();
    showFeedback(tableFeedback, `Updated ${data.full_name}’s membership details.`, 'success');
    await fetchMembers();
}

/**
 * Opens the delete confirmation modal.
 */
function openDeleteModal(member) {
    pendingDeleteId = member.id;
    deleteMemberName.textContent = member.full_name;
    deleteModal.showModal();
}

function closeDeleteModal() {
    pendingDeleteId = null;
    deleteModal.close();
}

/**
 * DELETE: Removes a member row from Supabase.
 */
async function handleConfirmDelete() {
    if (!supabaseClient || !pendingDeleteId) return;

    const targetId = pendingDeleteId;
    const targetName = deleteMemberName.textContent;

    confirmDeleteBtn.disabled = true;
    confirmDeleteBtn.textContent = 'Deleting...';

    const { error } = await supabaseClient
        .from(TABLE_NAME)
        .delete()
        .eq('id', targetId);

    confirmDeleteBtn.disabled = false;
    confirmDeleteBtn.textContent = 'Delete';

    if (error) {
        console.error('Error deleting member:', error);
        closeDeleteModal();
        showFeedback(tableFeedback, `Failed to delete member: ${error.message}`, 'error', 6000);
        return;
    }

    closeDeleteModal();
    showFeedback(tableFeedback, `${targetName} has been removed.`, 'success');
    await fetchMembers();
}

/**
 * Initializes Supabase client and attaches event listeners.
 */
function initApp() {
    registrationForm.addEventListener('submit', handleCreateMember);
    batchFilter.addEventListener('change', fetchMembers);
    refreshBtn.addEventListener('click', fetchMembers);

    editForm.addEventListener('submit', handleUpdateMember);
    closeEditModalBtn.addEventListener('click', closeEditModal);
    cancelEditBtn.addEventListener('click', closeEditModal);

    confirmDeleteBtn.addEventListener('click', handleConfirmDelete);
    closeDeleteModalBtn.addEventListener('click', closeDeleteModal);
    cancelDeleteBtn.addEventListener('click', closeDeleteModal);

    // Close dialogs when clicking on backdrop
    [editModal, deleteModal].forEach((dialog) => {
        dialog.addEventListener('click', (event) => {
            if (event.target === dialog) {
                dialog.close();
            }
        });
    });

    if (!window.supabase || typeof window.supabase.createClient !== 'function') {
        setConnectionStatus('error', 'SDK failed to load');
        renderStateRow('Supabase JS SDK could not be loaded. Check your internet connection.');
        return;
    }

    if (!hasValidCredentials()) {
        setupBanner.classList.remove('hidden');
        setConnectionStatus('warning', 'Setup required');
        renderStateRow('Configure Supabase credentials in script.js to load members.');
        return;
    }

    supabaseClient = window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY);
    fetchMembers();
}

document.addEventListener('DOMContentLoaded', initApp);
