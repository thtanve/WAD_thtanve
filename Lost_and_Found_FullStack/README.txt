LOST AND FOUND PORTAL - FULL STACK VERSION
Technology: HTML, CSS, JavaScript, Node.js, Express.js and MySQL.

IMPORTANT: Use this full-stack folder instead of opening the old frontend folder.
Open the site through http://localhost:3000, NOT Live Server.

REQUIREMENTS
- Node.js and npm
- MySQL Server and MySQL Workbench

STEP 1 - CREATE DATABASE
1. Open MySQL Workbench and connect to your local MySQL instance.
2. Open database.sql from this project in VS Code.
3. Copy all its contents.
4. Paste into a new SQL tab in Workbench and click the lightning bolt.
5. In Schemas, refresh and check for lost_and_found and its tables:
   users, items, claims, contact_messages.

STEP 2 - CREATE .env
1. In VS Code, make a copy of .env.example in the project root.
2. Rename the copy to exactly .env (not .env.txt).
3. Set DB_PASSWORD to your local MySQL password privately.
4. Keep DB_HOST=localhost, DB_USER=root, DB_NAME=lost_and_found.
5. Replace JWT_SECRET with a long random secret (at least 24 characters).
6. Save the file. Never share or upload .env.

STEP 3 - INSTALL PACKAGES
Open the VS Code terminal in the folder containing package.json and run:
npm install

STEP 4 - START SERVER
Run:
npm start
Wait for "MySQL connected successfully" and "running at http://localhost:3000".

STEP 5 - OPEN WEBSITE
Open http://localhost:3000 in your browser.
Do not use Live Server for the full-stack version.

FEATURES
- Registration and login with hashed passwords and JWT session token
- Lost/found report submission (login required)
- Image upload (JPG/PNG/WEBP, max 2 MB)
- Browse items from MySQL
- Search by keyword, status and category
- Contact form messages stored in MySQL
- Claims table and API endpoint for signed-in users

API ROUTES
POST /api/auth/register
POST /api/auth/login
GET  /api/auth/me
POST /api/items                 (login required; multipart form)
GET  /api/items                 (optional q, status, category filters)
GET  /api/items/:id
POST /api/items/:id/claims      (login required)
POST /api/contact
GET  /api/health

NOTES
- This is a college project starter, not a production deployment.
- JWT token is stored in browser localStorage for this demo.
- Never store plain-text passwords; the server hashes them using bcrypt.
- Do not commit .env or real user data to GitHub.
- Claims API is included; a dedicated claims dashboard/UI can be added later.
