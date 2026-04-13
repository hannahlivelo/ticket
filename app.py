from flask import Flask, render_template, request, jsonify, redirect, url_for
from flask_login import LoginManager, login_user, logout_user, login_required, current_user
from flask_bcrypt import Bcrypt
from flask_socketio import SocketIO, emit
from datetime import timedelta
from config import Config
from models import db, User, Ticket
from sqlalchemy import inspect, text

app = Flask(__name__)
app.config.from_object(Config)

bcrypt = Bcrypt(app)
socketio = SocketIO(app, cors_allowed_origins="*")

login_manager = LoginManager(app)
login_manager.login_view = 'index'
login_manager.login_message = 'Please log in to access this page.'

db.init_app(app)

# ================= DATABASE SETUP =================
with app.app_context():

    db.create_all()
    print("✅ Database tables created/verified")

    inspector = inspect(db.engine)
    columns = [col['name'] for col in inspector.get_columns('tickets')]

    # Add priority column if missing
    if 'priority' not in columns:
        try:
            db.session.execute(text('ALTER TABLE tickets ADD COLUMN priority ENUM("Low", "Medium", "High", "Urgent") DEFAULT "Medium"'))
            db.session.commit()
            print("✅ Priority column added with ENUM values: Low, Medium, High, Urgent")
        except Exception as e:
            db.session.rollback()
            print(f"❌ Error adding priority column: {e}")

    # Add escalated_to column if missing
    if 'escalated_to' not in columns:
        try:
            db.session.execute(text('ALTER TABLE tickets ADD COLUMN escalated_to VARCHAR(100)'))
            db.session.commit()
            print("✅ escalated_to column added")
        except Exception as e:
            db.session.rollback()
            print(f"❌ Error adding escalated_to column: {e}")

    # ========== UPDATE PRIORITY COLUMN TO ACCEPT 'URGENT' ==========
    try:
        for col in inspector.get_columns('tickets'):
            if col['name'] == 'priority':
                current_type = str(col['type'])
                print(f"Current priority column type: {current_type}")
                
                # Alter the column to include 'Urgent' in ENUM
                db.session.execute(text("""
                    ALTER TABLE tickets 
                    MODIFY COLUMN priority 
                    ENUM('Low', 'Medium', 'High', 'Urgent') 
                    DEFAULT 'Medium'
                """))
                db.session.commit()
                print("✅ Priority column updated - NOW ACCEPTS: Low, Medium, High, Urgent")
                break
    except Exception as e:
        db.session.rollback()
        print(f"⚠️ Could not alter priority column: {e}")
        print("💡 Try running this SQL directly in MySQL Workbench:")
        print("   ALTER TABLE tickets MODIFY COLUMN priority ENUM('Low', 'Medium', 'High', 'Urgent') DEFAULT 'Medium';")

    # ========== FIX STATUS ENUM AND UPDATE OLD DATA ==========
    try:
        # Check current status column type
        for col in inspector.get_columns('tickets'):
            if col['name'] == 'status':
                print(f"Current status column type: {col['type']}")
        
        # First, update any tickets with 'New' status to 'Pending'
        result = db.session.execute(text("SELECT COUNT(*) FROM tickets WHERE status = 'New'"))
        new_count = result.scalar()
        
        if new_count > 0:
            print(f"⚠️ Found {new_count} tickets with old 'New' status. Updating to 'Pending'...")
            db.session.execute(text("UPDATE tickets SET status = 'Pending' WHERE status = 'New'"))
            db.session.commit()
            print(f"✅ Updated {new_count} tickets from 'New' to 'Pending'")
        
        # Now alter the status column to use the updated ENUM (without 'New')
        db.session.execute(text("""
            ALTER TABLE tickets 
            MODIFY COLUMN status 
            ENUM('Pending', 'In Progress', 'Resolved', 'Escalated') 
            DEFAULT 'Pending'
        """))
        db.session.commit()
        print("✅ Status column updated - REMOVED 'New' status, default is now 'Pending'")
        
    except Exception as e:
        db.session.rollback()
        print(f"⚠️ Could not alter status column: {e}")

    # ================= FORCE CATEGORY COLUMN TO VARCHAR =================
    try:
        for col in inspector.get_columns('tickets'):
            if col['name'] == 'category':
                current_type = str(col['type'])
                print(f"📊 Current category column type: {current_type}")
                
                # FORCE it to be VARCHAR regardless of what it is now
                print("⚠️ Forcing category column to VARCHAR(255)...")
                db.session.execute(text('ALTER TABLE tickets MODIFY COLUMN category VARCHAR(255) NOT NULL'))
                db.session.commit()
                
                # Verify the change
                new_inspector = inspect(db.engine)
                for new_col in new_inspector.get_columns('tickets'):
                    if new_col['name'] == 'category':
                        print(f"✅ Category column is now: {str(new_col['type'])}")
                        print(f"✅ You can now store values like: 'Other - email', 'Other - cellphone', 'Other - printer', etc.")
                        break
                break
    except Exception as e:
        db.session.rollback()
        print(f"❌ Error forcing category column: {e}")
        print("💡 Try running this SQL directly in your database:")
        print("   ALTER TABLE tickets MODIFY COLUMN category VARCHAR(255) NOT NULL;")

    # ================= CLEAN UP ANY PROBLEMATIC TICKETS =================
    try:
        # Check if there are any tickets that might cause issues
        result = db.session.execute(text("SELECT COUNT(*) FROM tickets"))
        ticket_count = result.scalar()
        print(f"📊 Total tickets in database: {ticket_count}")
        
        # No need to modify existing data - with VARCHAR column, all values are valid!
        print("✅ With VARCHAR column, all category values are now valid")
        
    except Exception as e:
        print(f"⚠️ Could not check tickets: {e}")

    # ================= CREATE ADMIN =================
    admin = User.query.filter_by(username='admin').first()

    if not admin:
        hashed_password = bcrypt.generate_password_hash('admin123').decode('utf-8')
        admin = User(
            username='admin',
            email='admin@company.com',
            password=hashed_password,
            full_name='System Administrator',
            role='admin'
        )
        db.session.add(admin)
        db.session.commit()
        print("✅ Admin created | admin / admin123")
    else:
        print("✅ Admin Already Exists")

    # ================= CREATE EMPLOYEE =================
    employee = User.query.filter_by(username='employee').first()

    if not employee:
        hashed_password = bcrypt.generate_password_hash('employee123').decode('utf-8')
        employee = User(
            username='employee',
            email='employee@company.com',
            password=hashed_password,
            full_name='Employee User',
            role='employee'
        )
        db.session.add(employee)
        db.session.commit()
        print("✅ Employee created | employee / employee123")
    else:
        print("✅ Employee already exists")


# ================= LOGIN MANAGER =================
@login_manager.user_loader
def load_user(user_id):
    return User.query.get(int(user_id))


# ================= PAGE ROUTES =================
@app.route('/')
def index():
    # Always go to login page first, regardless of session
    return render_template('login.html')


@app.route('/dashboard')
@login_required
def dashboard():
    return render_template('dashboard.html')


@app.route('/employee')
@login_required
def employee_portal():
    """Employee ticket submission page"""
    # Redirect admins to dashboard
    if current_user.role == 'admin':
        return redirect(url_for('dashboard'))
    return render_template('employee_form.html')


@app.route('/ticket_history')
@login_required
def ticket_history():
    """Employee ticket history page"""
    # Redirect admins to dashboard
    if current_user.role == 'admin':
        return redirect(url_for('dashboard'))
    return render_template('ticket_history.html')


# ================= LOGIN API =================
@app.route('/api/login', methods=['POST'])
def login():
    try:
        data = request.get_json()
        user = User.query.filter_by(username=data['username']).first()
        
        if user and bcrypt.check_password_hash(user.password, data['password']):
            login_user(user, remember=True, duration=timedelta(days=1))
            
            # Determine redirect based on role
            redirect_url = '/dashboard' if user.role == 'admin' else '/employee'
            
            return jsonify({
                'message': 'Login successful',
                'redirect': redirect_url,
                'user': {
                    'id': user.id,
                    'username': user.username,
                    'full_name': user.full_name,
                    'role': user.role,
                    'department': user.department,
                    'email': user.email
                }
            }), 200
            
        return jsonify({'error': 'Invalid credentials'}), 401
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500


# ================= LOGOUT =================
@app.route('/api/logout', methods=['POST'])
@login_required
def logout():
    logout_user()
    return jsonify({'message': 'Logout successful'}), 200


# ================= CURRENT USER =================
@app.route('/api/me')
@login_required
def get_current_user():
    return jsonify({
        'id': current_user.id,
        'username': current_user.username,
        'full_name': current_user.full_name,
        'role': current_user.role,
        'department': current_user.department,
        'email': current_user.email
    })


# ================= DASHBOARD STATS =================
@app.route('/api/dashboard-stats')
@login_required
def dashboard_stats():
    try:
        total = Ticket.query.count()
        pending = Ticket.query.filter_by(status="Pending").count()
        in_progress = Ticket.query.filter_by(status="In Progress").count()
        resolved = Ticket.query.filter_by(status="Resolved").count()
        escalated = Ticket.query.filter_by(status="Escalated").count()

        return jsonify({
            "total": total,
            "pending": pending,
            "in_progress": in_progress,
            "resolved": resolved,
            "escalated": escalated
        })

    except Exception as e:
        return jsonify({"error": str(e)})


# ================= NEW: COMPREHENSIVE CHART DATA API =================
@app.route('/api/dashboard-charts-data', methods=['GET'])
@login_required
def get_dashboard_charts_data():
    """Get all chart data in one request for the dashboard"""
    try:
        if current_user.role != 'admin':
            return jsonify({'error': 'Unauthorized'}), 403
        
        from datetime import datetime, timedelta
        from sqlalchemy import func
        
        # Get current date and calculate weekday range
        today = datetime.now().date()
        
        # Find the most recent Monday
        days_since_monday = today.weekday()  # Monday = 0, Sunday = 6
        last_monday = today - timedelta(days=days_since_monday)
        
        # Create list of weekdays (Monday to Friday)
        weekdays = []
        for i in range(5):  # 0 = Monday, 4 = Friday
            day = last_monday + timedelta(days=i)
            weekdays.append(day)
        
        # Initialize weekday counts
        weekday_counts = {
            'monday': 0,
            'tuesday': 0,
            'wednesday': 0,
            'thursday': 0,
            'friday': 0
        }
        
        # Get tickets created in the last week
        one_week_ago = today - timedelta(days=7)
        recent_tickets = Ticket.query.filter(
            Ticket.created_at >= one_week_ago
        ).all()
        
        # Count tickets by weekday
        for ticket in recent_tickets:
            if ticket.created_at:
                ticket_date = ticket.created_at.date()
                # Check if it's within Monday-Friday of current week
                if last_monday <= ticket_date <= (last_monday + timedelta(days=4)):
                    weekday_name = ticket_date.strftime('%A').lower()
                    if weekday_name in weekday_counts:
                        weekday_counts[weekday_name] += 1
        
        # Get category counts
        tickets = Ticket.query.all()
        categories = {
            'hardware': 0,
            'software': 0,
            'network': 0,
            'others': 0
        }
        
        for ticket in tickets:
            category = ticket.category.lower() if ticket.category else ''
            if 'hardware' in category:
                categories['hardware'] += 1
            elif 'software' in category:
                categories['software'] += 1
            elif 'network' in category:
                categories['network'] += 1
            else:
                categories['others'] += 1
        
        # Get status counts
        status_counts = {
            'pending': Ticket.query.filter_by(status="Pending").count(),
            'in_progress': Ticket.query.filter_by(status="In Progress").count(),
            'resolved': Ticket.query.filter_by(status="Resolved").count(),
            'escalated': Ticket.query.filter_by(status="Escalated").count()
        }
        
        return jsonify({
            'weekdays': weekday_counts,
            'categories': categories,
            'status': status_counts
        })
        
    except Exception as e:
        return jsonify({'error': str(e)}), 500


# ================= GET TICKETS =================
@app.route('/api/tickets', methods=['GET'])
@login_required
def get_tickets():
    try:
        if current_user.role == 'admin':
            tickets = Ticket.query.order_by(Ticket.created_at.desc()).all()
        else:
            tickets = Ticket.query.filter_by(user_id=current_user.id).order_by(Ticket.created_at.desc()).all()

        return jsonify([ticket.to_dict() for ticket in tickets])

    except Exception as e:
        return jsonify({'error': str(e)}), 500


# ================= GET SINGLE TICKET =================
@app.route('/api/tickets/<int:ticket_id>', methods=['GET'])
@login_required
def get_ticket(ticket_id):
    try:
        ticket = Ticket.query.get_or_404(ticket_id)
        
        if current_user.role != 'admin' and ticket.user_id != current_user.id:
            return jsonify({'error': 'Unauthorized'}), 403
            
        return jsonify(ticket.to_dict())
    except Exception as e:
        return jsonify({'error': str(e)}), 500


# ================= CREATE TICKET =================
@app.route('/api/tickets', methods=['POST'])
@login_required
def create_ticket():
    try:
        data = request.get_json()
        print("=" * 50)
        print("CREATE TICKET - Received data:", data)
        print("Current user:", current_user.id, current_user.username, current_user.role)
        
        required_fields = ['department', 'category', 'description']
        for field in required_fields:
            if field not in data or not data[field]:
                print(f"Missing field: {field}")
                return jsonify({'error': f'Missing required field: {field}'}), 400
        
        # Map priority values - ensure 'Urgent' is accepted
        priority_value = data.get('priority', 'Medium')
        # If priority is empty or invalid, default to Medium
        if not priority_value:
            priority_value = 'Medium'
        
        print("Attempting to create ticket with:")
        print(f"  user_id: {current_user.id}")
        print(f"  name: {data.get('name', current_user.full_name)}")
        print(f"  department: {data['department']}")
        print(f"  category: {data['category']}")
        print(f"  priority: {priority_value}")
        print(f"  description: {data['description'][:50]}...")
        print(f"  device_info: {data.get('device_info', '')}")
        
        new_ticket = Ticket(
            user_id=current_user.id,
            name=data.get('name', current_user.full_name),
            department=data['department'],
            category=data['category'],
            priority=priority_value,
            description=data['description'],
            device_info=data.get('device_info', ''),
            status='Pending'
        )
        
        db.session.add(new_ticket)
        db.session.commit()
        
        print(f"✅ Ticket created successfully with ID: {new_ticket.id} | Status: Pending | Priority: {priority_value}")
        print("=" * 50)
        
        socketio.emit('ticket_created', new_ticket.to_dict())
        
        return jsonify(new_ticket.to_dict()), 201
        
    except Exception as e:
        db.session.rollback()
        print("❌ ERROR creating ticket:")
        print("Error type:", type(e).__name__)
        print("Error message:", str(e))
        import traceback
        traceback.print_exc()
        print("=" * 50)
        return jsonify({'error': str(e)}), 500


# ================= UPDATE TICKET STATUS =================
@app.route('/api/tickets/<int:ticket_id>/status', methods=['PUT'])
@login_required
def update_ticket_status(ticket_id):
    try:
        ticket = Ticket.query.get_or_404(ticket_id)
        
        if current_user.role != 'admin':
            return jsonify({'error': 'Unauthorized'}), 403

        data = request.get_json()
        
        old_status = ticket.status
        ticket.status = data['status']
        
        if data['status'] == 'Escalated' and 'escalated_to' in data:
            ticket.escalated_to = data['escalated_to']
        else:
            ticket.escalated_to = None
        
        db.session.commit()
        
        socketio.emit('ticket_updated', {
            'ticket_id': ticket.id,
            'old_status': old_status,
            'ticket': ticket.to_dict()
        })
        
        return jsonify({'success': True, 'ticket': ticket.to_dict()})
    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500


# ================= GET ESCALATED TICKETS =================
@app.route('/api/tickets/escalated', methods=['GET'])
@login_required
def get_escalated_tickets():
    try:
        if current_user.role != 'admin':
            return jsonify({'error': 'Unauthorized'}), 403
            
        tickets = Ticket.query.filter_by(status='Escalated').order_by(Ticket.created_at.desc()).all()
        return jsonify([ticket.to_dict() for ticket in tickets])
    except Exception as e:
        return jsonify({'error': str(e)}), 500


# ================= DELETE TICKET =================
@app.route('/api/tickets/<int:ticket_id>', methods=['DELETE'])
@login_required
def delete_ticket(ticket_id):
    try:
        if current_user.role != 'admin':
            return jsonify({'error': 'Unauthorized'}), 403

        ticket = Ticket.query.get_or_404(ticket_id)

        db.session.delete(ticket)
        db.session.commit()

        socketio.emit('ticket_deleted', ticket_id)

        return jsonify({'success': True})

    except Exception as e:
        db.session.rollback()
        return jsonify({'error': str(e)}), 500


# ================= SOCKET =================
@socketio.on('connect')
def handle_connect():
    if current_user.is_authenticated:
        emit('connected', {'message': 'Connected'})


# ================= BEFORE REQUEST =================
@app.before_request
def before_request():
    print(f"Request path: {request.path}")
    print(f"User authenticated: {current_user.is_authenticated}")
    if current_user.is_authenticated:
        print(f"Current user: {current_user.username}")


# ================= RUN SERVER =================
if __name__ == '__main__':
    socketio.run(app, host='0.0.0.0', port=5000, debug=True)

    