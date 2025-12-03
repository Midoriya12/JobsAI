# JobsAI - Tinder for Jobs

A full-stack job application platform that allows users to swipe through tech job listings and automatically submit applications using AI-powered automation.

## Features

- **Tinder-Style Swipe Interface**: Swipe right to apply, left to pass
- **AI-Powered Draft Prep**: Inspects external forms and prepares answers/cover letters for client-side autofill
- **Multi-Platform Support**: Web app (Next.js) and mobile app (React Native)
- **Intelligent Job Matching**: Vector search and semantic matching for personalized job recommendations
- **Real-Time Application Tracking**: Monitor application status in real-time
- **Headless Browser Automation**: Uses Puppeteer only to inspect forms; the user's browser performs the final fill & submit

## Application autofill (draft-based)

- Backend opens the job URL in headless mode to **inspect the form only** (see `FormInspectorService`).
- The orchestrator combines the form schema, job description, and the user's application profile to build JSON drafts in `application_drafts`.
- Drafts are exposed via `GET /jobs/applications/:id/draft`; errors land in `applications.lastError`.
- Client-side code (extension/webview) should fetch the draft and run `web/lib/autofill-client.ts` to populate the live page; the backend never submits the real form.
- Status flow: `CREATED` -> `PREPARING` -> `READY_TO_APPLY` -> `USER_OPENED_FORM`/`SUBMITTED` or `FAILED`.
- Debugging: check `application.agentLogs`, the job queue (`GET /jobs/queue/status`), and browser console logs from the autofill script for missing selectors.

## 📁 Project Structure

```
JobsAI/
├── backend/              # NestJS API server
│   ├── src/
│   │   ├── auth/        # Authentication module (JWT)
│   │   ├── user/        # User management & profile
│   │   ├── job/         # Job listings & swipe logic
│   │   ├── automation/  # BullMQ queue & Puppeteer worker
│   │   ├── openai/      # OpenAI integration
│   │   ├── storage/     # S3 file storage
│   │   └── prisma/      # Database ORM
│   └── prisma/          # Database schema
├── web/                 # Next.js web frontend
│   ├── app/            # App router pages
│   ├── components/     # React components
│   ├── context/        # Auth context
│   └── lib/            # API client
├── mobile/              # React Native mobile app (to be implemented)
└── docker-compose.yml   # Local PostgreSQL + Redis
```

## 🛠 Tech Stack

### Backend
- **Framework**: NestJS with TypeScript
- **Database**: PostgreSQL with pgvector extension (via Supabase)
- **ORM**: Prisma 5.x
- **Authentication**: JWT with Passport
- **Queue**: BullMQ with Redis (Upstash)
- **Automation**: Puppeteer for headless browser automation
- **AI**: OpenAI API for cover letter generation and embeddings
- **Storage**: AWS S3 for resume storage
- **Scraping**: Puppeteer + Cheerio

### Frontend
- **Web**: Next.js 15 with TypeScript
- **Styling**: Tailwind CSS
- **State Management**: React Context API
- **Animations**: Framer Motion for swipe gestures
- **HTTP Client**: Axios

### Mobile
- **Framework**: React Native (Expo) - to be implemented

## 📦 Installation & Setup

### Prerequisites
- Node.js 18+ and npm
- Docker (optional, for local PostgreSQL)
- Supabase account (for production database)
- Upstash account (for Redis)
- AWS account (for S3 storage)
- OpenAI API key

### 1. Clone the Repository

```bash
git clone <repository-url>
cd JobsAI
```

### 2. Backend Setup

```bash
cd backend
npm install
```

#### Environment Variables

Create `.env` file in the backend directory:

```env
# Database
DATABASE_URL="postgresql://postgres:password@localhost:5432/jobsai?schema=public"
# For Supabase (production):
# DATABASE_URL="postgresql://postgres:[YOUR_PASSWORD]@db.jfzeehtedqfrocxlsxws.supabase.co:5432/postgres"

# Redis
REDIS_URL="rediss://default:YOUR_UPSTASH_PASSWORD@YOUR_HOST.upstash.io:6379"

# Storage (S3)
S3_ENDPOINT="https://s3.us-east-2.amazonaws.com"
S3_ACCESS_KEY="YOUR_AWS_ACCESS_KEY"
S3_SECRET_KEY="YOUR_AWS_SECRET_KEY"
S3_BUCKET="your-bucket-name"
S3_REGION="us-east-2"
S3_FORCE_PATH_STYLE=false

# AI & External APIs
OPENAI_API_KEY="sk-proj-YOUR_OPENAI_KEY"

# Security
JWT_SECRET="your-random-secret-key-here"
JWT_REFRESH_SECRET="your-random-refresh-secret-here"

# Server
PORT=3001
NODE_ENV=development
```

#### Database Setup

**Option A: Using Local Docker PostgreSQL**

```bash
# Start PostgreSQL and Redis
docker-compose up -d

# Run Prisma migrations
npx prisma db push

# Generate Prisma client
npx prisma generate
```

**Option B: Using Supabase**

1. Create a Supabase project at [supabase.com](https://supabase.com)
2. Get your connection string from Project Settings > Database
3. Update `DATABASE_URL` in `.env`
4. Run `npx prisma db push`

Alternatively, run the SQL schema manually in Supabase SQL Editor:

```bash
# Copy the contents of backend/schema.sql and run it in Supabase
```

#### Start Backend Server

```bash
npm run start:dev
```

The API will be available at `http://localhost:3001`

### 3. Web Frontend Setup

```bash
cd web
npm install
```

#### Environment Variables

Create `.env.local` file in the web directory:

```env
NEXT_PUBLIC_API_URL=http://localhost:3001
```

#### Start Development Server

```bash
npm run dev
```

The web app will be available at `http://localhost:3000`

### 4. Mobile App Setup (Optional)

```bash
cd mobile
npx create-expo-app@latest .
npm install axios react-native-gesture-handler
npm start
```

## 🎯 Usage

### 1. Create an Account

Visit `http://localhost:3000` and click "Get Started" to create an account.

### 2. Upload Your Resume

Go to your profile and upload a PDF or DOCX resume. This will be used for all applications.

### 3. Start Swiping!

Navigate to the Jobs page and start swiping through job listings:
- **Swipe Right / Click ✓**: Apply to the job
- **Swipe Left / Click ✕**: Pass on the job

### 4. Track Applications

Visit the "My Applications" page to see all jobs you've applied to and their status:
- **PENDING**: Queued for submission
- **SUBMITTED**: Successfully submitted
- **FAILED**: Needs manual completion

## 🔧 API Endpoints

### Authentication
- `POST /auth/signup` - Register new user
- `POST /auth/login` - Login and get JWT token

### User
- `GET /user/profile` - Get current user profile
- `PATCH /user/profile` - Update profile
- `POST /user/resume` - Upload resume file

### Jobs
- `GET /jobs?limit=20` - Get available jobs
- `POST /jobs/swipe` - Swipe on a job (direction: LEFT|RIGHT)
- `GET /jobs/applications` - Get user's applications

### Scraper
- `POST /scraper/seed` - Seed sample jobs
- `POST /scraper/scrape` - Trigger job scraping

## 🤖 Automation System

The platform uses a sophisticated automation system:

1. **Job Queue**: When a user swipes right, an application is created and added to a BullMQ queue
2. **Worker Process**: Background workers pick up jobs from the queue
3. **AI Cover Letter**: OpenAI generates a personalized cover letter
4. **Puppeteer Automation**:
   - Detects the ATS platform (Greenhouse, Lever, Workday, etc.)
   - Fills out forms with user data
   - Uploads resume
   - Submits the application
5. **Status Update**: Updates application status to SUBMITTED or FAILED

### Supported ATS Platforms

- ✅ Greenhouse
- ✅ Lever
- ⚠️ Workday (limited support)
- ✅ Generic forms (best effort)

## 📊 Database Schema

```sql
User
  - id (UUID)
  - email (unique)
  - password (hashed)
  - name
  - resumeUrl
  - createdAt, updatedAt

Job
  - id (UUID)
  - title
  - company
  - location
  - description
  - url
  - source
  - externalId
  - embedding (vector for semantic search)
  - createdAt, updatedAt

Application
  - id (UUID)
  - status (PENDING|SUBMITTED|FAILED|INTERVIEW|OFFER|REJECTED)
  - userId -> User
  - jobId -> Job
  - createdAt, updatedAt

UserJobSwipe
  - id (UUID)
  - userId -> User
  - jobId -> Job
  - direction (LEFT|RIGHT)
  - createdAt
```

## 🌍 Deployment

### Backend (Heroku/Railway/Render)

1. Set all environment variables
2. Build: `npm run build`
3. Start: `npm run start:prod`

### Frontend (Vercel/Netlify)

1. Connect your Git repository
2. Set `NEXT_PUBLIC_API_URL` environment variable
3. Deploy automatically on push

### Docker Deployment

```bash
# Build backend
cd backend
docker build -t jobsai-backend .

# Build web
cd web
docker build -t jobsai-web .

# Run with docker-compose
docker-compose up -d
```

## 🔒 Security Considerations

- All passwords are hashed with bcrypt
- JWT tokens for authentication
- File upload validation (PDF/DOCX only, 10MB limit)
- Rate limiting on API endpoints (implement with @nestjs/throttler)
- CORS configuration for production
- Environment variables for sensitive data

## 🐛 Troubleshooting

### Database Connection Issues

If Prisma can't connect:
1. Check Docker containers: `docker ps`
2. Verify DATABASE_URL format
3. For Supabase, use the connection pooler URL
4. Run `npx prisma db push` to create tables

### Puppeteer Issues

If automation fails:
1. Ensure Chromium dependencies are installed
2. For Docker, use `--no-sandbox` flag
3. Check screenshots in `backend/screenshots/` for debugging
4. Review logs for specific error messages

### Redis Connection Issues

If BullMQ fails:
1. Verify REDIS_URL format (rediss:// for SSL)
2. Check Upstash dashboard for connection limits
3. Test Redis connection with redis-cli

## 📝 TODO / Future Enhancements

- [ ] Add Elasticsearch for advanced job search
- [ ] Implement email notifications for application updates
- [ ] Add interview scheduling features
- [ ] Expand to India and other regions
- [ ] Implement company verification system
- [ ] Add ML-based job recommendations
- [ ] Build comprehensive mobile app
- [ ] Add application analytics dashboard
- [ ] Implement referral system
- [ ] Add premium features (priority applications, etc.)

## 🤝 Contributing

Contributions are welcome! Please follow these steps:

1. Fork the repository
2. Create a feature branch
3. Make your changes
4. Write tests
5. Submit a pull request

## 📄 License

MIT License - see LICENSE file for details

## 🙏 Acknowledgments

- Inspired by Sorce (YC F25)
- Built with NestJS, Next.js, and React Native
- Powered by OpenAI and Puppeteer

## 📧 Support

For issues or questions, please open a GitHub issue or contact [your-email@example.com]

---

**Happy Job Hunting! 🎯**