# Baangs - CCTV Field Service Management App

## Overview
Baangs is a comprehensive field service management application designed for CCTV installation and maintenance businesses. It replaces spreadsheet-based workflows with a unified mobile and web platform.

## Key Features
1. **User Management**: Admin portal for creating, editing, and deactivating users with role-based access (Admin, Technician, Manager)
2. **Job Management**: Create, assign, and track CCTV service requests with auto-generated Job IDs
3. **Attendance Tracking**: GPS-enabled check-in/check-out with photo verification and remarks
4. **Customer Database**: Deduplicated customer records with automatic job count tracking
5. **Billing & Invoicing**: Automated profit calculation and invoice generation
6. **Dashboard & Analytics**: Real-time insights on jobs, revenue, and technician performance

## User Roles
- **Admin/Dispatcher**: Full access - manage jobs, users, customers, and view dashboards
- **Technician**: View assigned jobs, update status, record attendance, add visit notes
- **Manager/Viewer**: Read-only access to dashboards and reports

## Technical Stack
- **Frontend**: Expo (React Native) with React Navigation
- **Backend**: FastAPI with MongoDB
- **Authentication**: JWT-based with bcrypt password hashing
- **Image Storage**: Base64 format in MongoDB
- **Device Features**: GPS location tracking, camera for photos

## Data Models
- Users (authentication and role management)
- Staff (technician profiles)
- Customers (deduplicated by phone number)
- Jobs/ServiceRequests (with auto-generated IDs)
- DailyUpdates (status update logs)
- AttendanceRecords (GPS + photo verification)
- Invoices (billing and profit tracking)

## Non-Functional Requirements
- Responsive design for mobile devices
- Timezone: Asia/Kolkata
- Secure authentication with encrypted passwords
- Graceful permission handling for GPS and camera
- No vendor lock-in - exportable codebase
