from flask_sqlalchemy import SQLAlchemy
from flask_login import UserMixin
from datetime import datetime

db = SQLAlchemy()

class User(UserMixin, db.Model):
    __tablename__ = 'users'
    
    id = db.Column(db.Integer, primary_key=True)
    username = db.Column(db.String(50), unique=True, nullable=False)
    email = db.Column(db.String(100), unique=True, nullable=False)
    password = db.Column(db.String(255), nullable=False)
    full_name = db.Column(db.String(100), nullable=False)
    department = db.Column(db.String(50))
    role = db.Column(db.Enum('admin', 'employee'), default='employee')
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    # Relationships
    tickets_created = db.relationship('Ticket', foreign_keys='Ticket.user_id', backref='creator', lazy=True)
    tickets_assigned = db.relationship('Ticket', foreign_keys='Ticket.assigned_to', backref='technician', lazy=True)
    
    def __repr__(self):
        return f'<User {self.username}>'

class Ticket(db.Model):
    __tablename__ = 'tickets'
    
    id = db.Column(db.Integer, primary_key=True)
    user_id = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=False)
    name = db.Column(db.String(100), nullable=False)
    department = db.Column(db.String(50), nullable=False)
    # CHANGED: From Enum to String(255) to allow ANY text like "Other - airpods", "Other - email", etc.
    category = db.Column(db.String(255), nullable=False)  # <-- NOW VARCHAR(255)
    priority = db.Column(db.Enum('Low', 'Medium', 'High', 'Critical'), default='Medium')
    description = db.Column(db.Text, nullable=False)
    device_info = db.Column(db.String(255), nullable=False)
    # CHANGED: Removed 'New' from status enum
    status = db.Column(db.Enum('Pending', 'In Progress', 'Resolved', 'Escalated'), default='Pending')
    assigned_to = db.Column(db.Integer, db.ForeignKey('users.id'), nullable=True)
    escalated_to = db.Column(db.String(255), nullable=True)  # Store as JSON string or comma-separated
    created_at = db.Column(db.DateTime, default=datetime.utcnow)
    updated_at = db.Column(db.DateTime, default=datetime.utcnow, onupdate=datetime.utcnow)
    
    def __repr__(self):
        return f'<Ticket {self.id}: {self.category} - {self.priority}>'
    
    def to_dict(self):
        # Parse escalated_to if it's stored as JSON
        escalated_list = []
        if self.escalated_to:
            try:
                import json
                escalated_list = json.loads(self.escalated_to)
            except:
                escalated_list = self.escalated_to.split(',') if self.escalated_to else []
        
        return {
            'id': self.id,
            'ticket_number': f"TICKET-{self.id}",
            'name': self.name or 'Unknown User',
            'department': self.department or 'Not Specified',
            'category': self.category or 'Other',  # This will now show full values like "Other - email"
            'priority': self.priority or 'Medium',
            'description': self.description or 'No description provided',
            'device_info': self.device_info or 'Not specified',
            'status': self.status or 'Pending',
            'created_at': self.created_at.strftime('%Y-%m-%d %H:%M:%S') if self.created_at else None,
            'updated_at': self.updated_at.strftime('%Y-%m-%d %H:%M:%S') if self.updated_at else None,
            'user_id': self.user_id,
            'assigned_to': self.assigned_to,
            'escalated_to': escalated_list,
            'creator_name': self.creator.full_name if self.creator else self.name,
            'technician_name': self.technician.full_name if self.technician else None
        }