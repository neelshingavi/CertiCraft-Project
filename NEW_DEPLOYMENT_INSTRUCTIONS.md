# 🚀 New Account Deployment Guide

This guide will help you deploy CertiCraft (with the new Dynamic Email feature) to a fresh Render and Supabase account.

## Phase 1: Set Up Cloud Resources

### 1. Create Supabase Project (Database)
1. Log in to [supabase.com](https://supabase.com).
2. Click **"New Project"**.
3. **Important:** Create a strong database password and **SAVE IT**. You will need it in step 3.
4. Once the project is created:
   - Go to **Project Settings** (gear icon) -> **API**.
   - Copy the `Project URL` and `service_role` key.
   - Go to **Project Settings** -> **Database** -> **Connection String**.
   - Copy the URI (select "Nodejs" or "URI" tab). It looks like: `postgresql://postgres:[YOUR-PASSWORD]@...`

### 2. Create GitHub Repository
1. Go to [github.com/new](https://github.com/new).
2. Create a repository named `certicraft-v2` (or similar).
3. Push your local code to this new repository:
   ```bash
   # Run these commands in your CertiCraft folder
   git remote remove origin
   git remote add origin https://github.com/YOUR_USERNAME/certicraft-v2.git
   git add .
   git commit -m "Ready for new deployment"
   git push -u origin main
   ```

## Phase 2: Deploy Backend to Render

1. Log in to [render.com](https://render.com).
2. Click **New +** -> **Web Service**.
3. Connect your new GitHub repository.
4. **Settings:**
   - **Name:** `certicraft-backend`
   - **Root Directory:** `backend`
   - **Runtime:** `Node`
   - **Build Command:** `npm install`
   - **Start Command:** `npm start`
   - **Instance Type:** Free

5. **Environment Variables:**
   Click "Advanced" or "Environment Variables" and add these keys. 
   *(Replace placeholders with your actual values)*

   ```text
   NODE_ENV=production
   
   # Database (From Supabase)
   DATABASE_URL=postgresql://postgres:[PASSWORD]@[HOST]:[PORT]/postgres
   
   # App Secrets
   JWT_SECRET=generate-a-random-secure-string-here-32-chars
   
   # Dynamic Email Configuration (I generated this for you)
   ENCRYPTION_KEY=5230a8bf6061db88faad781be802dce28ddc2f41e90c76e1843c9d8ad4505150
   ENABLE_DYNAMIC_EMAIL=true
   
   # Email Service (Optional - for default behavior)
   MAIL_HOST=smtp.gmail.com
   MAIL_PORT=587
   MAIL_USERNAME=your-email@gmail.com
   MAIL_PASSWORD=your-app-password
   
   # Supabase Storage (Optional but recommended)
   SUPABASE_URL=https://your-project.supabase.co
   SUPABASE_SERVICE_KEY=your-service-role-key
   
   # Frontend Linking (Update AFTER deploying frontend)
   FRONTEND_URL=https://your-frontend-app.onrender.com
   ```

6. Click **"Create Web Service"**.

## Phase 3: Deploy Frontend to Render

1. On Render dashboard, click **New +** -> **Static Site**.
2. Connect the same GitHub repository.
3. **Settings:**
   - **Name:** `certicraft-frontend`
   - **Root Directory:** `frontend`
   - **Build Command:** `npm install && npm run build`
   - **Publish Directory:** `dist`

4. **Environment Variables:**
   ```text
   VITE_API_BASE_URL=https://your-backend-app.onrender.com
   ```
   *(Get the URL from the backend service you just created)*

5. Click **"Create Static Site"**.

## Phase 4: Final Link

1. Copy your new **Frontend URL** (e.g., `https://certicraft-frontend.onrender.com`).
2. Go back to your **Backend Service** on Render -> **Environment**.
3. Update `FRONTEND_URL` and `CORS_ORIGINS` with this frontend URL.
4. Save Changes. This will trigger a restart.

## ✅ Done!
Your project is now deployed on a new account with the Dynamic Email feature enabled!
