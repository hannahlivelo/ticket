import pymysql

try:
    # Try to connect to MySQL
    connection = pymysql.connect(
        host='localhost',
        user='root',
        password='12345678',
        database='it_ticketing_system',
        port=3306
    )
    print("✅ MySQL connection successful!")
    
    # Check if tables exist
    with connection.cursor() as cursor:
        cursor.execute("SHOW TABLES")
        tables = cursor.fetchall()
        print("Tables in database:")
        for table in tables:
            print(f"  - {table[0]}")
    
    connection.close()
    
except Exception as e:
    print(f"❌ MySQL connection failed: {e}")
    print(f"Error type: {type(e).__name__}")