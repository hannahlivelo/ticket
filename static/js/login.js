// static/js/login.js

document.getElementById('loginForm').addEventListener('submit', async function(e) {
    e.preventDefault();
    
    const username = document.getElementById('username').value.trim();
    const password = document.getElementById('password').value;
    const messageDiv = document.getElementById('message');
    const loginBtn = document.querySelector('.btn-login');
    
    messageDiv.textContent = '';
    messageDiv.className = 'message';
    
    if (!username || !password) {
        messageDiv.textContent = 'Please enter both username and password';
        messageDiv.className = 'message error';
        return;
    }
    
    const originalText = loginBtn.textContent;
    loginBtn.textContent = 'Logging in...';
    loginBtn.disabled = true;
    
    try {
        const response = await fetch('/api/login', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({
                username: username,
                password: password
            })
        });
        
        const data = await response.json();
        
        if (response.ok) {
            messageDiv.textContent = 'Login successful! Redirecting...';
            messageDiv.className = 'message success';
            
            // Store user info
            if (data.user) {
                sessionStorage.setItem('user', JSON.stringify(data.user));
            }
            
            // IMPORTANT: Use the redirect from server response
            // If server doesn't send redirect, determine based on role
            const redirectUrl = data.redirect || (data.user.role === 'admin' ? '/dashboard' : '/employee');
            
            setTimeout(() => {
                window.location.href = redirectUrl;
            }, 1000);
        } else {
            messageDiv.textContent = data.error || 'Invalid username or password';
            messageDiv.className = 'message error';
            loginBtn.textContent = originalText;
            loginBtn.disabled = false;
        }
    } catch (error) {
        console.error('Login error:', error);
        messageDiv.textContent = 'Connection error. Please try again.';
        messageDiv.className = 'message error';
        loginBtn.textContent = originalText;
        loginBtn.disabled = false;
    }
});