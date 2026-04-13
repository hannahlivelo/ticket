// ============= INITIALIZATION =============
const socket = io();
let allTickets = [];
let currentUser = null;
let weekdayChart = null;

// ============= HELPER FUNCTIONS =============
function showAlert(message, type) {
    const alertDiv = document.createElement('div');
    alertDiv.className = `fixed top-5 right-5 z-[9999] min-w-[300px] max-w-[400px] animate-slideIn`;
    alertDiv.innerHTML = `
        <div class="flex items-center gap-3 p-4 rounded-xl shadow-xl ${
            type === 'success' ? 'bg-green-50 border-l-4 border-green-500' :
            type === 'error' ? 'bg-red-50 border-l-4 border-red-500' :
            'bg-blue-50 border-l-4 border-blue-500'
        }">
            <span class="text-2xl">${type === 'success' ? '✅' : type === 'error' ? '❌' : 'ℹ️'}</span>
            <span class="flex-1 text-sm font-medium text-gray-700">${message}</span>
            <button onclick="this.parentElement.parentElement.remove()" class="text-gray-400 hover:text-gray-600">✕</button>
        </div>
    `;
    document.body.appendChild(alertDiv);
    
    setTimeout(() => {
        alertDiv.style.opacity = '0';
        alertDiv.style.transform = 'translateX(100%)';
        alertDiv.style.transition = 'all 0.3s ease-out';
        setTimeout(() => alertDiv.remove(), 300);
    }, 3000);
}

// Add animation styles
const style = document.createElement('style');
style.textContent = `
    @keyframes slideIn {
        from {
            opacity: 0;
            transform: translateX(100%);
        }
        to {
            opacity: 1;
            transform: translateX(0);
        }
    }
    .animate-slideIn {
        animation: slideIn 0.3s ease-out;
    }
`;
document.head.appendChild(style);

// ============= AUTH CHECK =============
async function checkAuth() {
    try {
        const response = await fetch('/api/me');
        
        if (!response.ok) {
            window.location.href = '/';
            return false;
        }
        
        const userData = await response.json();
        currentUser = userData;
        sessionStorage.setItem('user', JSON.stringify(userData));
        
        // Redirect employees to employee page
        if (userData.role === 'employee' && window.location.pathname === '/dashboard') {
            window.location.href = '/employee';
            return false;
        }
        
        updateUIForRole();
        return true;
    } catch (error) {
        console.error('Auth check error:', error);
        window.location.href = '/';
        return false;
    }
}

function updateUIForRole() {
    // Update user display in the top bar
    const userNameElement = document.querySelector('.hidden.lg\\:block p.text-xs.font-bold');
    const userRoleElement = document.querySelector('.hidden.lg\\:block p.text-\\[10px\\]');
    const userAvatar = document.querySelector('img[alt="User avatar"]');
    
    if (userNameElement && currentUser) {
        userNameElement.textContent = currentUser.full_name || 'System Admin';
    }
    if (userRoleElement && currentUser) {
        userRoleElement.textContent = currentUser.role === 'admin' ? 'System Admin' : 'Support Staff';
    }
    if (userAvatar && currentUser && currentUser.avatar_url) {
        userAvatar.src = currentUser.avatar_url;
    }
}

// ============= LOGOUT =============
async function logout() {
    if (confirm('Are you sure you want to logout?')) {
        try {
            await fetch('/api/logout', { method: 'POST' });
            sessionStorage.removeItem('user');
            showAlert('Logged out successfully', 'success');
            setTimeout(() => window.location.href = '/', 1000);
        } catch (error) {
            showAlert('Error logging out', 'error');
        }
    }
}

// ============= PAGE LOADING =============
function loadPage(page, element) {
    // Update active menu
    document.querySelectorAll('aside nav a').forEach(item => {
        item.classList.remove('bg-white', 'dark:bg-slate-800', 'text-blue-700', 'dark:text-blue-300', 'shadow-sm');
        item.classList.add('text-slate-600', 'dark:text-slate-400');
    });
    if (element) {
        element.classList.add('bg-white', 'dark:bg-slate-800', 'text-blue-700', 'dark:text-blue-300', 'shadow-sm');
        element.classList.remove('text-slate-600', 'dark:text-slate-400');
    }

    // Hide all views (add view containers if needed)
    // For now, we'll just refresh the dashboard data since we're replacing the single-page approach
    if (page === 'dashboard') {
        loadDashboardStats();
        updateChartsAndCategories();
        loadRecentTickets();
        loadRecentLogTrace();
    } else if (page === 'tickets') {
        showAlert('Ticket queue view coming soon!', 'info');
    }
}

// ============= DASHBOARD STATS =============
async function loadDashboardStats() {
    try {
        const response = await fetch('/api/dashboard-stats');
        const data = await response.json();
        
        // Update the bento cards
        const cards = document.querySelectorAll('.bg-surface-container-lowest.p-6.rounded-xl');
        
        // Card 1: Resolved Tickets (128)
        if (cards[0]) {
            const resolvedCount = data.resolved || 0;
            cards[0].querySelector('.text-4xl').textContent = resolvedCount;
        }
        
        // Card 2: Active Tickets (14)
        if (cards[1]) {
            const activeCount = (data.in_progress || 0) + (data.pending || 0);
            cards[1].querySelector('.text-4xl').textContent = activeCount;
        }
        
        // Card 3: Awaiting Response (03)
        if (cards[2]) {
            const awaitingCount = data.escalated || 0;
            cards[2].querySelector('.text-4xl').textContent = awaitingCount.toString().padStart(2, '0');
        }
        
        // Also update the summary line
        const systemHealthSpan = document.querySelector('.text-on-surface-variant.font-medium.text-sm span');
        if (systemHealthSpan && data) {
            const totalActive = (data.in_progress || 0) + (data.pending || 0);
            if (totalActive < 10) {
                systemHealthSpan.textContent = 'OPTIMIZED';
                systemHealthSpan.className = 'text-tertiary font-bold';
            } else if (totalActive < 20) {
                systemHealthSpan.textContent = 'STABLE';
                systemHealthSpan.className = 'text-primary font-bold';
            } else {
                systemHealthSpan.textContent = 'DEGRADED';
                systemHealthSpan.className = 'text-error font-bold';
            }
        }
        
        return data;
    } catch (error) {
        console.error('Error loading stats:', error);
        return null;
    }
}

// ============= UPDATE CHARTS & CATEGORIES =============
async function updateChartsAndCategories() {
    try {
        const response = await fetch('/api/dashboard-charts-data');
        
        if (!response.ok) {
            throw new Error(`HTTP error! status: ${response.status}`);
        }
        
        const data = await response.json();
        console.log('Chart data received:', data);
        
        // Update category bars
        updateCategoryBars(data.categories);
        
        // Update weekday line chart (SVG-based)
        updateWeekdayLineChart(data.weekdays);
        
    } catch (error) {
        console.error('Error updating charts:', error);
    }
}

function updateCategoryBars(categories) {
    const categoryItems = document.querySelectorAll('.space-y-5 > div');
    
    const categoryMap = {
        'Software': categories.software || 0,
        'Hardware': categories.hardware || 0,
        'Network': categories.network || 0,
        'Others': categories.others || 0
    };
    
    const total = Object.values(categoryMap).reduce((a, b) => a + b, 0);
    
    categoryItems.forEach(item => {
        const labelSpan = item.querySelector('.flex.justify-between span:first-child');
        const valueSpan = item.querySelector('.flex.justify-between span:last-child');
        const progressBar = item.querySelector('.bg-primary, .bg-secondary, .bg-tertiary, .bg-on-surface');
        
        if (labelSpan && valueSpan && progressBar) {
            const category = labelSpan.textContent;
            const count = categoryMap[category] || 0;
            const percentage = total > 0 ? ((count / total) * 100).toFixed(0) : 0;
            
            valueSpan.textContent = `${count} (${percentage}%)`;
            progressBar.style.width = `${percentage}%`;
        }
    });
}

function updateWeekdayLineChart(weekdays) {
    const days = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
    const values = [
        weekdays.monday || 0,
        weekdays.tuesday || 0,
        weekdays.wednesday || 0,
        weekdays.thursday || 0,
        weekdays.friday || 0,
        weekdays.saturday || 0,
        weekdays.sunday || 0
    ];
    
    // Update the SVG line chart
    const svg = document.querySelector('.chart-grid svg');
    if (!svg) return;
    
    const maxValue = Math.max(...values, 1);
    const width = 100;
    const height = 100;
    const padding = 10;
    
    // Calculate points for the active tickets line (primary)
    const points = values.map((value, index) => {
        const x = (index / (days.length - 1)) * (width - padding * 2) + padding;
        const y = height - padding - (value / maxValue) * (height - padding * 2);
        return `${x},${y}`;
    }).join(' ');
    
    // Update the path
    let activePath = svg.querySelector('path.text-primary');
    if (!activePath) {
        activePath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        activePath.classList.add('text-primary');
        activePath.setAttribute('fill', 'none');
        activePath.setAttribute('stroke', 'currentColor');
        activePath.setAttribute('stroke-width', '2');
        activePath.setAttribute('stroke-linecap', 'round');
        svg.appendChild(activePath);
    }
    
    if (points) {
        const pathD = `M ${points}`;
        activePath.setAttribute('d', pathD);
    }
    
    // Update data labels for peaks
    const maxIndex = values.indexOf(Math.max(...values));
    const maxDay = days[maxIndex];
    const maxValueCount = values[maxIndex];
    
    // Update or create peak label
    let peakLabel = svg.parentElement.querySelector('.absolute.bg-primary');
    if (!peakLabel) {
        // Create peak label if it doesn't exist
        const container = svg.parentElement;
        peakLabel = document.createElement('div');
        peakLabel.className = 'absolute bg-primary text-on-primary text-[10px] px-1.5 py-0.5 rounded shadow-sm font-bold z-20';
        container.appendChild(peakLabel);
    }
    
    // Position the peak label (simplified positioning)
    const xPosition = (maxIndex / (days.length - 1)) * 100;
    peakLabel.style.left = `${xPosition}%`;
    peakLabel.style.top = `${20 - (values[maxIndex] / maxValue) * 15}%`;
    peakLabel.textContent = maxValueCount;
    
    // Update x-axis labels
    const xAxisLabels = svg.parentElement.querySelectorAll('.absolute.bottom-1 .flex.justify-between span');
    if (xAxisLabels.length === 7) {
        days.forEach((day, index) => {
            if (xAxisLabels[index]) {
                xAxisLabels[index].textContent = day.substring(0, 3);
            }
        });
    }
}

// ============= RECENT TICKETS FEED =============
async function loadRecentTickets() {
    try {
        const response = await fetch('/api/tickets?limit=5');
        const tickets = await response.json();
        
        const container = document.querySelector('.bg-surface-container-low.rounded-2xl.p-1.overflow-hidden');
        if (!container) return;
        
        if (tickets.length === 0) {
            container.innerHTML = '<div class="text-center py-8 text-on-surface-variant">No tickets found</div>';
            return;
        }
        
        const categoryMap = {
            'Network': 'NET',
            'Security': 'SEC',
            'System': 'SYS',
            'Hardware': 'HW',
            'Software': 'SW'
        };
        
        container.innerHTML = tickets.map(ticket => {
            const category = ticket.category || 'Other';
            const categoryCode = categoryMap[category] || category.substring(0, 3).toUpperCase();
            const statusClass = getStatusClass(ticket.status);
            const statusText = ticket.status || 'Pending';
            const timeAgo = getTimeAgo(new Date(ticket.created_at));
            
            return `
                <div class="bg-white p-5 rounded-xl flex items-center justify-between group hover:bg-surface-container-high transition-all duration-200 cursor-pointer" onclick="viewTicketDetails(${ticket.id})">
                    <div class="flex items-center gap-4">
                        <div class="w-10 h-10 rounded-lg bg-surface-container flex items-center justify-center text-on-surface-variant font-bold text-xs uppercase">
                            ${categoryCode}
                        </div>
                        <div>
                            <h4 class="font-bold text-on-surface text-sm group-hover:text-primary transition-colors">${ticket.name || 'Untitled'} - ${ticket.issue || ticket.description || ''}</h4>
                            <div class="flex items-center gap-3 mt-1">
                                <span class="text-[10px] font-bold text-on-surface-variant tracking-widest uppercase">ID: ${ticket.ticket_number || 'TKT-' + ticket.id}</span>
                                <span class="h-1 w-1 rounded-full bg-slate-300"></span>
                                <span class="text-[10px] font-bold text-on-surface-variant tracking-widest uppercase">${timeAgo}</span>
                            </div>
                        </div>
                    </div>
                    <span class="px-3 py-1 rounded-full text-[10px] font-black uppercase ${statusClass}">${statusText}</span>
                </div>
            `;
        }).join('');
        
    } catch (error) {
        console.error('Error loading recent tickets:', error);
    }
}

function getStatusClass(status) {
    const statusLower = (status || '').toLowerCase();
    if (statusLower === 'resolved') return 'bg-tertiary-container text-on-tertiary-container';
    if (statusLower === 'in progress') return 'bg-secondary-container text-on-secondary-container';
    if (statusLower === 'escalated') return 'bg-error-container text-on-error-container';
    return 'bg-secondary-container text-on-secondary-container';
}

function getTimeAgo(date) {
    const now = new Date();
    const diffMs = now - date;
    const diffMins = Math.floor(diffMs / 60000);
    const diffHours = Math.floor(diffMs / 3600000);
    const diffDays = Math.floor(diffMs / 86400000);
    
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    if (diffHours < 24) return `${diffHours}h ago`;
    return `${diffDays}d ago`;
}

// ============= RECENT LOG TRACE =============
async function loadRecentLogTrace() {
    try {
        // Fetch recent activities (you'll need to create this endpoint)
        const response = await fetch('/api/recent-activities?limit=3');
        
        if (!response.ok) {
            // Use mock data if endpoint doesn't exist
            loadMockLogTrace();
            return;
        }
        
        const activities = await response.json();
        const container = document.querySelector('.lg\\:col-span-4 .space-y-8.pl-4');
        if (!container) return;
        
        container.innerHTML = activities.map(activity => `
            <div class="relative flex gap-4">
                <img alt="${activity.user_name}" class="w-8 h-8 rounded-full border-2 border-white shadow-sm z-10" src="${activity.avatar_url || 'https://via.placeholder.com/32'}">
                <div>
                    <p class="text-[11px] font-black text-on-surface tracking-tight leading-none mb-1">${activity.user_name} <span class="font-normal text-on-surface-variant">${activity.action}</span></p>
                    <p class="text-xs text-on-surface-variant leading-relaxed">${activity.description}</p>
                    <p class="text-[10px] text-primary-dim font-bold mt-2 uppercase tracking-tighter">${getTimeAgo(new Date(activity.created_at))}</p>
                </div>
            </div>
        `).join('');
        
    } catch (error) {
        console.error('Error loading log trace:', error);
        loadMockLogTrace();
    }
}

function loadMockLogTrace() {
    const container = document.querySelector('.lg\\:col-span-4 .space-y-8.pl-4');
    if (!container) return;
    
    const mockActivities = [
        {
            user: 'Alex Rivet',
            action: 'commented on TKT-9421',
            description: 'Latency traced to submarine cable maintenance. Rerouting traffic via SG node.',
            time: '14m ago'
        },
        {
            user: 'Sarah Chen',
            action: 'attached a log file',
            description: 'network_trace_log.txt',
            time: '1h ago'
        },
        {
            user: 'Marcus Thorne',
            action: 'resolved TKT-9418',
            description: 'Proxy configuration validated for cloud sync. Security audit passed.',
            time: '2h ago'
        }
    ];
    
    container.innerHTML = mockActivities.map(activity => `
        <div class="relative flex gap-4">
            <div class="w-8 h-8 rounded-full bg-primary flex items-center justify-center text-white text-xs font-bold z-10">
                ${activity.user.charAt(0)}
            </div>
            <div>
                <p class="text-[11px] font-black text-on-surface tracking-tight leading-none mb-1">${activity.user} <span class="font-normal text-on-surface-variant">${activity.action}</span></p>
                <p class="text-xs text-on-surface-variant leading-relaxed">${activity.description}</p>
                <p class="text-[10px] text-primary-dim font-bold mt-2 uppercase tracking-tighter">${activity.time}</p>
            </div>
        </div>
    `).join('');
}

// ============= TICKET DETAILS MODAL =============
async function viewTicketDetails(ticketId) {
    if (event) {
        event.preventDefault();
        event.stopPropagation();
    }
    
    try {
        const response = await fetch(`/api/tickets/${ticketId}`);
        
        if (!response.ok) {
            showAlert('Failed to load ticket details', 'error');
            return;
        }
        
        const ticket = await response.json();
        
        const modalHtml = `
            <div class="fixed inset-0 bg-black/50 flex items-center justify-center z-[9999] animate-fadeIn" onclick="if(event.target === this) closeModal()">
                <div class="bg-white rounded-2xl max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto animate-slideUp">
                    <div class="sticky top-0 bg-white border-b border-slate-200 px-6 py-4 flex justify-between items-center">
                        <h2 class="text-xl font-black text-on-surface tracking-tight">Ticket Details</h2>
                        <button onclick="closeModal()" class="text-slate-400 hover:text-slate-600 transition-colors">
                            <span class="material-symbols-outlined">close</span>
                        </button>
                    </div>
                    
                    <div class="p-6 space-y-4">
                        <div class="flex justify-between items-center">
                            <span class="text-sm font-bold text-on-surface-variant">Ticket #: ${ticket.ticket_number || 'TKT-' + ticket.id}</span>
                            <span class="px-3 py-1 rounded-full text-xs font-bold uppercase ${getPriorityClass(ticket.priority)}">${ticket.priority || 'Medium'}</span>
                        </div>
                        
                        <div class="grid grid-cols-2 gap-4">
                            <div>
                                <label class="text-xs font-bold text-on-surface-variant uppercase tracking-wider">Name</label>
                                <p class="text-sm font-medium text-on-surface mt-1">${ticket.name || 'N/A'}</p>
                            </div>
                            <div>
                                <label class="text-xs font-bold text-on-surface-variant uppercase tracking-wider">Department</label>
                                <p class="text-sm font-medium text-on-surface mt-1">${ticket.department || 'N/A'}</p>
                            </div>
                            <div>
                                <label class="text-xs font-bold text-on-surface-variant uppercase tracking-wider">Category</label>
                                <p class="text-sm font-medium text-on-surface mt-1">${ticket.category || 'N/A'}</p>
                            </div>
                            <div>
                                <label class="text-xs font-bold text-on-surface-variant uppercase tracking-wider">Status</label>
                                <p class="text-sm font-medium mt-1">
                                    <span class="inline-block px-2 py-1 rounded-full text-xs font-bold ${getStatusClass(ticket.status)}">${ticket.status || 'Pending'}</span>
                                </p>
                            </div>
                        </div>
                        
                        <div>
                            <label class="text-xs font-bold text-on-surface-variant uppercase tracking-wider">Issue Description</label>
                            <p class="text-sm text-on-surface mt-1 p-3 bg-surface-container-low rounded-lg">${ticket.issue || ticket.description || 'No description provided'}</p>
                        </div>
                        
                        <div>
                            <label class="text-xs font-bold text-on-surface-variant uppercase tracking-wider">Device Information</label>
                            <p class="text-sm text-on-surface mt-1">${ticket.device_info || 'No device information provided'}</p>
                        </div>
                        
                        <div>
                            <label class="text-xs font-bold text-on-surface-variant uppercase tracking-wider">Created At</label>
                            <p class="text-sm text-on-surface mt-1">${new Date(ticket.created_at).toLocaleString()}</p>
                        </div>
                        
                        ${currentUser && currentUser.role === 'admin' ? `
                            <div class="border-t border-slate-200 pt-4 mt-4">
                                <label class="text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-2 block">Update Status</label>
                                <select id="modalStatus" class="w-full px-3 py-2 rounded-lg border border-slate-200 focus:outline-none focus:ring-2 focus:ring-primary mb-3">
                                    <option value="Pending" ${ticket.status === 'Pending' ? 'selected' : ''}>Pending</option>
                                    <option value="In Progress" ${ticket.status === 'In Progress' ? 'selected' : ''}>In Progress</option>
                                    <option value="Resolved" ${ticket.status === 'Resolved' ? 'selected' : ''}>Resolved</option>
                                    <option value="Escalated" ${ticket.status === 'Escalated' ? 'selected' : ''}>Escalated</option>
                                </select>
                                
                                <div id="escalationSection" style="display: ${ticket.status === 'Escalated' ? 'block' : 'none'}" class="mb-3">
                                    <label class="text-xs font-bold text-on-surface-variant uppercase tracking-wider mb-2 block">Escalate to</label>
                                    <div class="space-y-2">
                                        <label class="flex items-center gap-2">
                                            <input type="checkbox" id="escalateJake" value="jake" class="rounded border-slate-300">
                                            <span class="text-sm">Sir Jake</span>
                                        </label>
                                        <label class="flex items-center gap-2">
                                            <input type="checkbox" id="escalateJeff" value="jeff" class="rounded border-slate-300">
                                            <span class="text-sm">Sir Jeff</span>
                                        </label>
                                    </div>
                                </div>
                                
                                <button onclick="updateTicketStatus(${ticket.id})" class="w-full cta-gradient text-on-primary py-2 rounded-lg font-bold text-sm">
                                    Update Status
                                </button>
                            </div>
                        ` : ''}
                    </div>
                </div>
            </div>
        `;
        
        const existingModal = document.getElementById('ticketModal');
        if (existingModal) existingModal.remove();
        
        document.body.insertAdjacentHTML('beforeend', modalHtml);
        
        // Add event listener for status change
        const statusSelect = document.getElementById('modalStatus');
        if (statusSelect) {
            statusSelect.addEventListener('change', function() {
                const escalationSection = document.getElementById('escalationSection');
                if (escalationSection) {
                    escalationSection.style.display = this.value === 'Escalated' ? 'block' : 'none';
                }
            });
        }
        
        // Load escalation data if needed
        if (ticket.escalated_to) {
            try {
                const escalated = JSON.parse(ticket.escalated_to);
                if (document.getElementById('escalateJake')) {
                    document.getElementById('escalateJake').checked = escalated.includes('jake');
                }
                if (document.getElementById('escalateJeff')) {
                    document.getElementById('escalateJeff').checked = escalated.includes('jeff');
                }
            } catch(e) {}
        }
        
    } catch (error) {
        console.error('Error loading ticket details:', error);
        showAlert('Error loading ticket details', 'error');
    }
}

function getPriorityClass(priority) {
    const priorityLower = (priority || 'medium').toLowerCase();
    if (priorityLower === 'high') return 'bg-red-100 text-red-700';
    if (priorityLower === 'low') return 'bg-green-100 text-green-700';
    return 'bg-yellow-100 text-yellow-700';
}

async function updateTicketStatus(ticketId) {
    const status = document.getElementById('modalStatus').value;
    
    let escalatedTo = [];
    if (status === 'Escalated') {
        if (document.getElementById('escalateJake')?.checked) escalatedTo.push('jake');
        if (document.getElementById('escalateJeff')?.checked) escalatedTo.push('jeff');
    }
    
    try {
        const response = await fetch(`/api/tickets/${ticketId}/status`, {
            method: 'PUT',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ 
                status: status,
                escalated_to: JSON.stringify(escalatedTo)
            })
        });
        
        const data = await response.json();
        
        if (response.ok) {
            showAlert('✅ Ticket status updated successfully', 'success');
            closeModal();
            
            // Refresh all dashboard components
            loadDashboardStats();
            updateChartsAndCategories();
            loadRecentTickets();
            loadRecentLogTrace();
        } else {
            showAlert('Error: ' + (data.error || 'Failed to update'), 'error');
        }
    } catch (error) {
        showAlert('Error: ' + error.message, 'error');
    }
}

function closeModal() {
    const modal = document.getElementById('ticketModal');
    if (modal) modal.remove();
}

// ============= NEW TICKET MODAL =============
function openNewTicketModal() {
    // You can implement this to match your design
    showAlert('New ticket form coming soon!', 'info');
}

// ============= SOCKET EVENTS =============
function setupSocketListeners() {
    socket.on('connect', () => {
        console.log('Connected to server');
    });

    socket.on('new_ticket', (ticket) => {
        showAlert('🎫 New ticket submitted!', 'success');
        // Refresh dashboard data
        loadDashboardStats();
        updateChartsAndCategories();
        loadRecentTickets();
        loadRecentLogTrace();
    });
    
    socket.on('ticket_updated', (data) => {
        showAlert(`Ticket #${data.ticket_id} updated`, 'info');
        // Refresh dashboard data
        loadDashboardStats();
        updateChartsAndCategories();
        loadRecentTickets();
        loadRecentLogTrace();
    });
}

// ============= SEARCH FUNCTIONALITY =============
function setupSearch() {
    const searchInput = document.querySelector('.relative.w-96 input');
    if (searchInput) {
        searchInput.addEventListener('keypress', async (e) => {
            if (e.key === 'Enter') {
                const query = e.target.value.trim();
                if (query) {
                    try {
                        const response = await fetch(`/api/tickets/search?q=${encodeURIComponent(query)}`);
                        const results = await response.json();
                        showAlert(`Found ${results.length} tickets matching "${query}"`, 'info');
                        // You can implement search results display here
                    } catch (error) {
                        console.error('Search error:', error);
                    }
                }
            }
        });
    }
}

// ============= INITIALIZATION =============
document.addEventListener('DOMContentLoaded', async () => {
    // Add CSS animations
    const style = document.createElement('style');
    style.textContent = `
        @keyframes fadeIn {
            from { opacity: 0; }
            to { opacity: 1; }
        }
        @keyframes slideUp {
            from {
                opacity: 0;
                transform: translateY(20px);
            }
            to {
                opacity: 1;
                transform: translateY(0);
            }
        }
        .animate-fadeIn {
            animation: fadeIn 0.2s ease-out;
        }
        .animate-slideUp {
            animation: slideUp 0.3s ease-out;
        }
    `;
    document.head.appendChild(style);
    
    const authenticated = await checkAuth();
    if (authenticated && currentUser && currentUser.role === 'admin') {
        setupSocketListeners();
        setupSearch();
        
        // Load all dashboard data
        await loadDashboardStats();
        await updateChartsAndCategories();
        await loadRecentTickets();
        await loadRecentLogTrace();
        
        // Set up periodic refresh (every 30 seconds)
        setInterval(() => {
            loadDashboardStats();
            updateChartsAndCategories();
            loadRecentTickets();
            loadRecentLogTrace();
        }, 30000);
        
        // Attach event listeners to sidebar buttons
        const newTicketBtn = document.querySelector('aside .mt-auto button');
        if (newTicketBtn) {
            newTicketBtn.addEventListener('click', openNewTicketModal);
        }
        
        const headerNewTicketBtn = document.querySelector('.flex.flex-col.md\\:flex-row .cta-gradient');
        if (headerNewTicketBtn) {
            headerNewTicketBtn.addEventListener('click', openNewTicketModal);
        }
        
        // Attach logout to settings button (you may want to add a logout option)
        const settingsBtn = document.querySelector('header button:last-of-type');
        if (settingsBtn) {
            settingsBtn.addEventListener('click', () => {
                // Show logout option or open settings modal
                if (confirm('Do you want to logout?')) {
                    logout();
                }
            });
        }
    }
});

// Close modal when clicking outside
window.onclick = function(event) {
    const modal = document.getElementById('ticketModal');
    if (event.target === modal) {
        closeModal();
    }
};