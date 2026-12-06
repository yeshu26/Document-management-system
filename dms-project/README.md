# 📁 Document Management System (DMS)

A web-based Document Management System built for the **Object Oriented Analysis & Software Engineering Lab** mini project (Lendi Institute of Engineering and Technology, CSSE).
It implements the requirements from the project's SRS (IEEE 830): role-based access, folders, document upload/download, automatic versioning, sharing, search and an audit log.

## ✨ Features (mapped to the SRS)
| Req. | Feature |
|------|---------|
| FR-01, FR-02 | Registration and login (passwords hashed, SHA-256 in this demo) |
| FR-03, BR-03 | Roles: Admin, Manager, Employee. Only Admin can change roles |
| FR-04, BR-02 | Create / rename / delete folders (confirmation if not empty) |
| FR-05, FR-06 | Upload PDF, DOCX, XLSX, PNG, JPG up to 25 MB. Download with permission check |
| FR-07, FR-08, BR-01 | Automatic versions on update, restore any previous version |
| FR-09 | Share a document or folder with *view* or *edit* permission, revoke any time |
| FR-10 | Search by name, tag and upload-date range |
| FR-11, FR-12 | Audit log of every action (Admin sees all, Manager sees own + own documents) |
| BR-04 | Soft delete to Trash, auto-purged after 30 days |
| NFR-02 | Session expires after 20 minutes of inactivity |

## ▶ How to run (VS Code)
1. Install [VS Code](https://code.visualstudio.com/) and the **Live Server** extension.
2. Open this folder in VS Code (`File → Open Folder`).
3. Right-click `index.html` → **Open with Live Server**. *(Or simply double-click `index.html`.)*

No installation, no server, no database setup needed.

### Demo accounts
| Role | Email | Password |
|------|-------|----------|
| Admin | admin@dms.com | admin123 |
| Manager | manager@dms.com | manager123 |
| Employee | employee@dms.com | emp123 |

## 🧱 Tech stack
HTML, CSS, vanilla JavaScript (OOAD layers: UI → logic → data). Metadata is kept in `localStorage`, file contents in `IndexedDB`, so everything stays in your browser.

## ⚠ Note
This is a front-end prototype for learning. A production system would use a backend (Node.js / Spring Boot / Django), MySQL, bcrypt + JWT and HTTPS as described in the report's design chapter.

## 🚀 Publish on GitHub Pages (free live link)
```bash
git init
git add .
git commit -m "Document Management System mini project"
git branch -M main
git remote add origin https://github.com/<your-username>/document-management-system.git
git push -u origin main
```
Then on GitHub: **Settings → Pages → Branch: main / root → Save**. Your live link will be `https://<your-username>.github.io/document-management-system/`.

## 👩‍💻 Author
Suvvada Yasaswini, CSSE, Lendi Institute of Engineering and Technology. Guide: Sk. Althaf Rahaman.
