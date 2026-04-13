from app import app, db
from models import Ticket

with app.app_context():
    tickets = Ticket.query.all()
    print(f"Total tickets: {len(tickets)}")
    
    if tickets:
        print("\n=== ALL TICKETS ===")
        for ticket in tickets:
            print(f"\nID: {ticket.id}")
            print(f"Name: {ticket.name}")
            print(f"Department: {ticket.department}")
            print(f"Title: {ticket.title}")
            print(f"Category: {ticket.category}")
            print(f"Priority: {ticket.priority}")
            print(f"Status: {ticket.status}")
            print(f"Description: {ticket.description[:50]}...")
            print(f"Device: {ticket.device_info}")
            print(f"Created: {ticket.created_at}")
            print("-" * 40)
    else:
        print("No tickets found in database")