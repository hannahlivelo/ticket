// ================= PRECISE MONOLITH - EMPLOYEE TICKET SYSTEM =================
// Connect to your backend with Socket.IO

const socket = io();
let currentUser = null;
let myTickets = [];

// ================= INITIALIZATION =================
document.addEventListener('DOMContentLoaded', async () => {
    await checkAuth();
    await loadMyTickets();
    
    // Add ticket history section to your Precise Monolith design
    addTicketHistorySection();
    
    // Setup form submission
    setupFormSubmission();
    
    setTimeout(() => {
        showNotification('Welcome to Precise Monolith Support', 'info');
    }, 500);
});

// ================= ADD TICKET HISTORY SECTION TO YOUR DESIGN =================
function addTicketHistorySection() {
    // Find the main content area after the form
    const mainContent = document.querySelector('main .max-w-5xl');
    if (!mainContent) return;
    
    // Check if history section already exists
    if (document.getElementById('historySection')) return;
    
    // Create the history section matching your design system
    const historySection = document.createElement('div');
    historySection.id = 'historySection';
    historySection.className = 'mt-16';
    historySection.innerHTML = `
        <div class="mb-8">
            <div class="flex items-center justify-between mb-4">
                <h3 class="text-2xl font-bold tracking-tight text-on-surface">My Tickets</h3>
                <button id="refreshTicketsBtn" class="px-4 py-2 text-sm font-medium text-primary hover:bg-surface-container-high rounded-lg transition-all flex items-center gap-2">
                    <span class="material-symbols-outlined text-base">refresh</span>
                    Refresh
                </button>
            </div>
            <p class="text-on-surface-variant text-sm">Track the status of your submitted tickets below.</p>
        </div>
        <div id="ticketQueue" class="space-y-4">
            <div class="bg-surface-container-lowest p-8 rounded-xl ambient-shadow text-center">
                <div class="flex items-center justify-center gap-3">
                    <div class="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                    <p class="text-on-surface-variant">Loading your tickets...</p>
                </div>
            </div>
        </div>
    `;
    
    // Insert after the form
    const formElement = document.querySelector('form');
    if (formElement && formElement.parentNode) {
        formElement.parentNode.insertBefore(historySection, formElement.nextSibling);
    }
    
    // Add refresh button listener
    const refreshBtn = document.getElementById('refreshTicketsBtn');
    if (refreshBtn) {
        refreshBtn.addEventListener('click', () => loadMyTickets(true));
    }
}

// ================= SOCKET.IO REAL-TIME UPDATES =================
socket.on('connect', () => {
    console.log('Connected to server for real-time updates');
});

socket.on('ticket_created', (ticket) => {
    if (ticket.user_id === currentUser?.id) {
        loadMyTickets();
    }
});

socket.on('ticket_updated', (data) => {
    console.log('Ticket updated:', data);
    
    if (data.ticket && data.ticket.user_id === currentUser?.id) {
        loadMyTickets();
        
        const oldStatus = data.old_status;
        const newStatus = data.ticket.status;
        
        if (oldStatus !== newStatus) {
            let message = '';
            let type = 'info';
            
            switch(newStatus) {
                case 'In Progress':
                    message = '🔧 Your ticket is now being worked on';
                    type = 'info';
                    break;
                case 'Resolved':
                    message = '✅ Your ticket has been resolved!';
                    type = 'success';
                    break;
                case 'Escalated':
                    message = '⚠️ Your ticket has been escalated to management';
                    type = 'warning';
                    break;
                case 'Pending':
                    message = '⏳ Your ticket is pending review';
                    type = 'info';
                    break;
                default:
                    message = `📢 Your ticket status changed to: ${newStatus}`;
            }
            
            showNotification(message, type);
        }
    }
});

socket.on('ticket_deleted', (ticketId) => {
    const hadTicket = myTickets.some(t => t.id === ticketId);
    if (hadTicket) {
        loadMyTickets();
        showNotification('🗑️ A ticket has been removed', 'info');
    }
});

// ================= AUTHENTICATION =================
async function checkAuth() {
    try {
        const response = await fetch('/api/me');
        
        if (!response.ok) {
            window.location.href = '/';
            return;
        }
        
        const userData = await response.json();
        currentUser = userData;
        
        if (userData.role !== 'employee') {
            showNotification('Admin users should use the dashboard', 'error');
            setTimeout(() => {
                window.location.href = '/dashboard';
            }, 2000);
            return;
        }
        
        displayUserInfo(userData);
        
    } catch (error) {
        console.error('Auth check error:', error);
        window.location.href = '/';
    }
}

function displayUserInfo(user) {
    // Find the sidebar user area or create one
    const sidebarDiv = document.querySelector('aside .mt-auto .flex');
    if (sidebarDiv) {
        const initials = user.full_name.split(' ').map(n => n[0]).join('').toUpperCase();
        sidebarDiv.innerHTML = `
            <img class="w-10 h-10 rounded-full object-cover bg-primary flex items-center justify-center text-white font-bold" 
                 src="https://ui-avatars.com/api/?name=${encodeURIComponent(user.full_name)}&background=455f88&color=fff" 
                 alt="${user.full_name}">
            <div class="overflow-hidden">
                <p class="text-xs font-bold truncate">${user.full_name}</p>
                <p class="text-[10px] text-on-surface-variant truncate">${user.department || 'Employee'}</p>
            </div>
        `;
    }
}

// ================= FORM SETUP =================
function setupFormSubmission() {
    const form = document.querySelector('form');
    if (!form) return;
    
    form.addEventListener('submit', async (e) => {
        e.preventDefault();
        
        // Get form values from your Precise Monolith design
        const name = document.querySelector('input[placeholder="Enter your full name"]')?.value.trim();
        const department = document.querySelector('select')?.value;
        const device_info = document.querySelector('input[placeholder="e.g. MacBook Pro 16, Dell XPS 13"]')?.value.trim();
        const description = document.querySelector('textarea')?.value.trim();
        
        // Get selected category
        let category = document.querySelector('input[name="category"]:checked')?.parentElement?.querySelector('span:last-child')?.textContent;
        if (!category) {
            category = 'Software'; // default
        }
        
        // Get urgency/priority
        let priority = 'Medium';
        const urgencySelected = document.querySelector('input[name="urgency"]:checked');
        if (urgencySelected) {
            const urgencyValue = urgencySelected.value;
            switch(urgencyValue) {
                case 'low': priority = 'Low'; break;
                case 'medium': priority = 'Medium'; break;
                case 'high': priority = 'High'; break;
                case 'urgent': priority = 'Urgent'; break;
                default: priority = 'Medium';
            }
        }
        
        // Validate required fields
        if (!name) {
            showNotification('Please enter your full name', 'error');
            return;
        }
        if (!department || department === 'Select Department') {
            showNotification('Please select your department', 'error');
            return;
        }
        if (!device_info) {
            showNotification('Please enter device information', 'error');
            return;
        }
        if (!description) {
            showNotification('Please describe your issue', 'error');
            return;
        }
        
        const formData = {
            name: name,
            department: department,
            category: category,
            device_info: device_info,
            description: description,
            priority: priority
        };
        
        console.log('Sending to server:', formData);
        
        const submitBtn = document.querySelector('button[type="submit"]');
        const originalText = submitBtn?.textContent || 'Submit Ticket';
        if (submitBtn) {
            submitBtn.textContent = 'Submitting...';
            submitBtn.disabled = true;
        }
        
        try {
            const response = await fetch('/api/tickets', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify(formData)
            });
            
            const data = await response.json();
            
            if (response.ok) {
                // Reset form
                document.querySelector('input[placeholder="Enter your full name"]').value = '';
                document.querySelector('select').selectedIndex = 0;
                document.querySelector('input[placeholder="e.g. MacBook Pro 16, Dell XPS 13"]').value = '';
                document.querySelector('textarea').value = '';
                
                // Reset urgency to default (Medium)
                const mediumRadio = document.querySelector('input[name="urgency"][value="medium"]');
                if (mediumRadio) mediumRadio.checked = true;
                
                // Reset category to Software (first option)
                const softwareRadio = document.querySelector('input[name="category"][value="software"]');
                if (softwareRadio) softwareRadio.checked = true;
                
                showNotification('Ticket submitted successfully!', 'success');
                await loadMyTickets();
                
                // Scroll to ticket history
                const historySection = document.getElementById('historySection');
                if (historySection) {
                    historySection.scrollIntoView({ behavior: 'smooth' });
                }
            } else {
                showNotification(data.error || 'Error submitting ticket', 'error');
            }
            
        } catch (error) {
            console.error('Error:', error);
            showNotification('Connection error. Please try again.', 'error');
        } finally {
            if (submitBtn) {
                submitBtn.textContent = originalText;
                submitBtn.disabled = false;
            }
        }
    });
}

// ================= LOAD AND DISPLAY TICKETS =================
async function loadMyTickets(showLoading = false) {
    const container = document.getElementById('ticketQueue');
    if (!container) return;
    
    if (showLoading) {
        container.innerHTML = `
            <div class="bg-surface-container-lowest p-8 rounded-xl ambient-shadow text-center">
                <div class="flex items-center justify-center gap-3">
                    <div class="w-5 h-5 border-2 border-primary border-t-transparent rounded-full animate-spin"></div>
                    <p class="text-on-surface-variant">Loading your tickets...</p>
                </div>
            </div>
        `;
    }
    
    try {
        const response = await fetch('/api/tickets');
        const tickets = await response.json();
        
        // Filter to current user's tickets
        const newTickets = tickets.filter(t => t.user_id === currentUser?.id);
        
        myTickets = newTickets;
        displayMyTickets();
        
    } catch (error) {
        console.error('Error loading tickets:', error);
        if (container) {
            container.innerHTML = `
                <div class="bg-surface-container-lowest p-8 rounded-xl ambient-shadow text-center">
                    <p class="text-error">Error loading tickets. Please try again.</p>
                </div>
            `;
        }
    }
}

function displayMyTickets() {
    const container = document.getElementById('ticketQueue');
    if (!container) return;
    
    if (myTickets.length === 0) {
        container.innerHTML = `
            <div class="bg-surface-container-lowest p-8 rounded-xl ambient-shadow text-center">
                <span class="material-symbols-outlined text-4xl text-on-surface-variant mb-2">confirmation_number</span>
                <p class="text-on-surface-variant">You haven't submitted any tickets yet</p>
                <p class="text-xs text-on-surface-variant mt-1">Submit a ticket above to get started</p>
            </div>
        `;
        return;
    }
    
    // Sort by created date descending (newest first)
    myTickets.sort((a, b) => new Date(b.created_at) - new Date(a.created_at));
    
    container.innerHTML = myTickets.map(ticket => {
        const statusClass = (ticket.status || 'Pending').replace(' ', '-').toLowerCase();
        const priorityClass = (ticket.priority || 'Medium').toLowerCase();
        const name = ticket.name || ticket.full_name || 'N/A';
        const issueText = ticket.issue || ticket.description || 'No description';
        const createdDate = new Date(ticket.created_at).toLocaleDateString();
        
        // Status color mapping for your design
        const statusColors = {
            'pending': 'bg-yellow-100 text-yellow-800',
            'in-progress': 'bg-blue-100 text-blue-800',
            'resolved': 'bg-green-100 text-green-800',
            'escalated': 'bg-red-100 text-red-800'
        };
        
        const priorityColors = {
            'low': 'bg-gray-100 text-gray-800',
            'medium': 'bg-yellow-100 text-yellow-800',
            'high': 'bg-orange-100 text-orange-800',
            'urgent': 'bg-red-100 text-red-800'
        };
        
        const statusColor = statusColors[statusClass] || 'bg-gray-100 text-gray-800';
        const priorityColor = priorityColors[priorityClass] || 'bg-gray-100 text-gray-800';
        
        return `
            <div class="bg-surface-container-lowest rounded-xl ambient-shadow overflow-hidden hover:shadow-lg transition-all cursor-pointer" onclick="viewTicketDetails(${ticket.id})">
                <div class="p-6">
                    <div class="flex items-center justify-between mb-3">
                        <div class="flex items-center gap-3">
                            <span class="text-xs font-mono text-on-surface-variant bg-surface-container-high px-2 py-1 rounded">#${ticket.id}</span>
                            <span class="text-sm font-medium text-on-surface">${name}</span>
                        </div>
                        <span class="text-xs text-on-surface-variant">${createdDate}</span>
                    </div>
                    
                    <p class="text-sm text-on-surface mb-4 line-clamp-2">${escapeHtml(issueText)}</p>
                    
                    <div class="flex items-center gap-3">
                        <span class="px-2 py-1 rounded-full text-xs font-medium ${statusColor}">${ticket.status || 'Pending'}</span>
                        <span class="px-2 py-1 rounded-full text-xs font-medium ${priorityColor}">${ticket.priority || 'Medium'}</span>
                        ${ticket.device_info ? `<span class="text-xs text-on-surface-variant">📱 ${escapeHtml(ticket.device_info.substring(0, 30))}</span>` : ''}
                    </div>
                </div>
            </div>
        `;
    }).join('');
}

// ================= TICKET DETAILS MODAL =================
async function viewTicketDetails(ticketId) {
    try {
        const response = await fetch(`/api/tickets/${ticketId}`);
        const ticket = await response.json();
        
        // Create or get modal
        let modal = document.getElementById('ticketDetailModal');
        if (!modal) {
            modal = document.createElement('div');
            modal.id = 'ticketDetailModal';
            modal.className = 'fixed inset-0 bg-black/50 flex items-center justify-center z-50 hidden';
            modal.innerHTML = `
                <div class="bg-surface-container-lowest rounded-xl max-w-2xl w-full mx-4 max-h-[90vh] overflow-y-auto">
                    <div class="sticky top-0 bg-surface-container-lowest border-b border-outline-variant px-6 py-4 flex justify-between items-center">
                        <h3 class="text-xl font-bold text-on-surface">Ticket Details</h3>
                        <button onclick="closeTicketModal()" class="p-1 hover:bg-surface-container-high rounded-lg transition-colors">
                            <span class="material-symbols-outlined">close</span>
                        </button>
                    </div>
                    <div id="modalTicketContent" class="p-6 space-y-4"></div>
                </div>
            `;
            document.body.appendChild(modal);
        }
        
        const contentDiv = document.getElementById('modalTicketContent');
        const statusClass = (ticket.status || 'Pending').replace(' ', '-').toLowerCase();
        
        let escalatedText = '';
        if (ticket.status === 'Escalated' && ticket.escalated_to) {
            if (Array.isArray(ticket.escalated_to)) {
                escalatedText = ticket.escalated_to.join(', ');
            } else {
                escalatedText = ticket.escalated_to;
            }
        }
        
        contentDiv.innerHTML = `
            <div class="grid grid-cols-2 gap-4">
                <div>
                    <label class="text-[10px] font-bold tracking-widest text-primary uppercase">Ticket ID</label>
                    <p class="text-sm font-mono mt-1">#${ticket.id}</p>
                </div>
                <div>
                    <label class="text-[10px] font-bold tracking-widest text-primary uppercase">Priority</label>
                    <p class="text-sm font-bold mt-1 capitalize">${ticket.priority || 'Medium'}</p>
                </div>
                <div>
                    <label class="text-[10px] font-bold tracking-widest text-primary uppercase">Status</label>
                    <p class="text-sm mt-1 capitalize">${ticket.status || 'Pending'}</p>
                </div>
                <div>
                    <label class="text-[10px] font-bold tracking-widest text-primary uppercase">Department</label>
                    <p class="text-sm mt-1">${ticket.department || 'N/A'}</p>
                </div>
                <div>
                    <label class="text-[10px] font-bold tracking-widest text-primary uppercase">Category</label>
                    <p class="text-sm mt-1">${ticket.category || 'N/A'}</p>
                </div>
                <div>
                    <label class="text-[10px] font-bold tracking-widest text-primary uppercase">Device Info</label>
                    <p class="text-sm mt-1">${ticket.device_info || 'Not provided'}</p>
                </div>
            </div>
            
            <div>
                <label class="text-[10px] font-bold tracking-widest text-primary uppercase">Description</label>
                <p class="text-sm mt-1 bg-surface-container-low p-3 rounded-lg">${escapeHtml(ticket.issue || ticket.description || 'No description')}</p>
            </div>
            
            ${escalatedText ? `
            <div>
                <label class="text-[10px] font-bold tracking-widest text-primary uppercase">Escalated To</label>
                <p class="text-sm mt-1">${escapeHtml(escalatedText)}</p>
            </div>
            ` : ''}
            
            <div class="grid grid-cols-2 gap-4 pt-2 border-t border-outline-variant">
                <div>
                    <label class="text-[10px] font-bold tracking-widest text-primary uppercase">Created</label>
                    <p class="text-xs mt-1">${new Date(ticket.created_at).toLocaleString()}</p>
                </div>
                <div>
                    <label class="text-[10px] font-bold tracking-widest text-primary uppercase">Last Updated</label>
                    <p class="text-xs mt-1">${new Date(ticket.updated_at || ticket.created_at).toLocaleString()}</p>
                </div>
            </div>
        `;
        
        modal.classList.remove('hidden');
        
    } catch (error) {
        console.error('Error loading ticket details:', error);
        showNotification('Error loading ticket details', 'error');
    }
}

function closeTicketModal() {
    const modal = document.getElementById('ticketDetailModal');
    if (modal) {
        modal.classList.add('hidden');
    }
}

// ================= NOTIFICATION SYSTEM =================
function showNotification(message, type = 'info') {
    // Remove existing notification
    const existing = document.querySelector('.custom-notification');
    if (existing) existing.remove();
    
    const notification = document.createElement('div');
    notification.className = `custom-notification fixed top-20 right-6 z-50 min-w-[280px] max-w-[400px] p-4 rounded-xl shadow-lg animate-slide-in`;
    
    const colors = {
        success: 'bg-green-500 text-white',
        error: 'bg-red-500 text-white',
        warning: 'bg-yellow-500 text-white',
        info: 'bg-primary text-white'
    };
    
    const icons = {
        success: '✅',
        error: '❌',
        warning: '⚠️',
        info: 'ℹ️'
    };
    
    notification.className += ` ${colors[type] || colors.info}`;
    notification.innerHTML = `
        <div class="flex items-center gap-3">
            <span class="text-xl">${icons[type] || icons.info}</span>
            <span class="flex-1 text-sm font-medium">${message}</span>
            <button onclick="this.parentElement.parentElement.remove()" class="opacity-70 hover:opacity-100">&times;</button>
        </div>
    `;
    
    document.body.appendChild(notification);
    
    setTimeout(() => {
        if (notification.parentElement) notification.remove();
    }, 5000);
}

// ================= LOGOUT =================
async function logout() {
    if (confirm('Are you sure you want to logout?')) {
        try {
            await fetch('/api/logout', { method: 'POST' });
            window.location.href = '/';
        } catch (error) {
            console.error('Logout error:', error);
            window.location.href = '/';
        }
    }
}

// ================= HELPER FUNCTIONS =================
function escapeHtml(str) {
    if (!str) return '';
    return str
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// Add animation styles if not present
if (!document.querySelector('#notification-styles')) {
    const style = document.createElement('style');
    style.id = 'notification-styles';
    style.textContent = `
        @keyframes slideIn {
            from {
                transform: translateX(100%);
                opacity: 0;
            }
            to {
                transform: translateX(0);
                opacity: 1;
            }
        }
        .animate-slide-in {
            animation: slideIn 0.3s ease-out;
        }
        .line-clamp-2 {
            display: -webkit-box;
            -webkit-line-clamp: 2;
            -webkit-box-orient: vertical;
            overflow: hidden;
        }
    `;
    document.head.appendChild(style);
}

// Auto-refresh tickets every 30 seconds if on page
setInterval(() => {
    if (document.getElementById('historySection')) {
        loadMyTickets();
    }
}, 30000);

// Close modal on outside click
document.addEventListener('click', (event) => {
    const modal = document.getElementById('ticketDetailModal');
    if (modal && !modal.classList.contains('hidden')) {
        if (event.target === modal) {
            closeTicketModal();
        }
    }
});

console.log('Precise Monolith Employee Portal Ready');