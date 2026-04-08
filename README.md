# FullStack-Bedaya

A comprehensive healthcare management system built with modern web technologies. This full-stack application provides tools for managing patients, clinics, pharmacy inventory, laboratory tests, and user administration in a healthcare environment.

## Features

- **Patient Management**: Comprehensive adult and pediatric patient records
- **Clinic Management**: Multi-clinic support with visit tracking
- **Pharmacy Module**: Medicine inventory, dispensing control, and stock management
- **Laboratory Module**: Blood, urine, and stool test management
- **User Management**: Role-based access control and authentication
- **Real-time Synchronization**: Live updates across the application
- **Audit Logging**: Complete activity tracking for compliance
- **Responsive UI**: Modern, accessible interface built with React and Tailwind CSS

## Tech Stack

### Frontend
- **React 18** with TypeScript
- **Vite** for build tooling and development server
- **Tailwind CSS** for styling
- **Radix UI** for accessible components
- **React Router** for navigation
- **Redux Toolkit** for state management
- **React Query** for server state management
- **React Hook Form** with Zod validation

### Backend
- **Node.js** with Express
- **TypeScript** for type safety
- **PostgreSQL** database with Sequelize ORM
- **JWT** authentication with refresh tokens
- **Socket.io** for real-time features
- **bcryptjs** for password hashing
- **Pino** for logging

### Development & Testing
- **Vitest** for unit and integration testing
- **ESLint** and **Prettier** for code quality
- **Bun** runtime (alternative to Node.js)

## Prerequisites

- **Node.js** 18+ or **Bun** runtime
- **PostgreSQL** 12+
- **Git** for version control

## Installation

1. **Clone the repository:**
   ```bash
   git clone <repository-url>
   cd FullStack-Bedaya
   ```

2. **Install dependencies:**
   ```bash
   npm install
   # or
   bun install
   ```

3. **Set up environment variables:**
   Create a `.env` file in the root directory with the following variables:
   ```env
   # Database
   DATABASE_URL=postgresql://username:password@localhost:5432/bedaya_db

   # JWT
   JWT_SECRET=your-super-secret-jwt-key
   JWT_REFRESH_SECRET=your-refresh-token-secret

   # Server
   PORT=3000
   HOST=0.0.0.0
   NODE_ENV=development

   # CORS (optional, defaults to localhost origins)
   CORS_ORIGIN=http://localhost:3000
   ```

4. **Set up the database:**
   - Create a PostgreSQL database named `bedaya_db`
   - The application will automatically create tables using Sequelize migrations

## Development

### Start Development Server
```bash
npm run dev
# or
bun run dev
```
This starts both the backend server and frontend development server with hot reloading.

### Start Individual Services

**Frontend only:**
```bash
npm run dev:client
```

**Backend only:**
```bash
npm run dev:node
# or
bun run dev:node
```

## Building

### Build for Production
```bash
npm run build:all
```
This builds both the frontend (Vite) and backend (TypeScript compilation).

### Build Frontend Only
```bash
npm run build
```

### Build Backend Only
```bash
npm run build:server
```

## Running in Production

```bash
npm start
# or
bun run start
```

## Testing

### Run All Tests
```bash
npm test
# or
bun test
```

### Run Tests with Vitest
```bash
npm run test:vitest
```

### Run Server Tests Only
```bash
npm run test:node
```

## Database Seeding

The project includes several seeding scripts for populating the database with test data:

### Create Admin User
```bash
npm run seed:admin
```

### Seed with Sample Data
```bash
npm run seed:full
```

### Massive Data Seeding (for performance testing)
```bash
npm run seed:massive
# Dry run (no actual database changes):
npm run seed:massive:dry
```

## Project Structure

```
FullStack-Bedaya/
├── server/                 # Backend application
│   ├── auth/              # Authentication logic
│   ├── constants/         # Application constants
│   ├── db/                # Database configuration
│   ├── middleware/        # Express middleware
│   ├── models/            # Sequelize models
│   ├── routes/            # API routes
│   ├── app.ts             # Express app setup
│   ├── dev.ts             # Development server
│   ├── prod.ts            # Production server
│   └── realtime.ts        # Socket.io setup
├── src/                   # Frontend application
│   ├── components/        # React components
│   │   ├── ui/           # Reusable UI components
│   │   └── ...           # Feature-specific components
│   ├── constants/         # Frontend constants
│   ├── hooks/            # Custom React hooks
│   ├── lib/              # Utilities and configurations
│   ├── store/            # Redux store and slices
│   ├── styles/           # Global styles
│   ├── utils/            # Helper functions
│   ├── App.tsx           # Main app component
│   └── main.tsx          # App entry point
├── shared/                # Shared code between frontend/backend
│   ├── schemas/          # Zod validation schemas
│   └── openapi.ts        # OpenAPI specification
├── tests/                 # Test files
│   ├── client/           # Frontend tests
│   └── server/           # Backend tests
├── tools/                 # Development tools
├── seed-*.ts             # Database seeding scripts
├── package.json          # Dependencies and scripts
├── vite.config.ts        # Vite configuration
├── tailwind.config.js    # Tailwind CSS configuration
├── tsconfig.json         # TypeScript configuration
└── README.md             # This file
```

## API Documentation

The application uses OpenAPI/Swagger for API documentation. When running in development mode, visit `/api-docs` to view the interactive API documentation.

## Code Quality

### Linting
```bash
npm run lint
```

### Formatting
```bash
npm run format
```

### Fix Imports
```bash
npm run fix-imports
```

## Contributing

1. Fork the repository
2. Create a feature branch: `git checkout -b feature/your-feature-name`
3. Make your changes and ensure tests pass
4. Run linting and formatting: `npm run lint && npm run format`
5. Commit your changes: `git commit -am 'Add some feature'`
6. Push to the branch: `git push origin feature/your-feature-name`
7. Submit a pull request

## License

This project is private and proprietary. All rights reserved.

## Support

For support or questions, please contact the development team.

