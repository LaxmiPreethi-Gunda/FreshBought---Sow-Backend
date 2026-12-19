import { Controller } from '@nestjs/common';

@Controller('auth')
export class AuthController {}

// Handled by Better Auth.

// POST --> http://localhost:5000/api/auth/sign-up/email
// POST --> http://localhost:5000/api/auth/sign-in/email
// GET --> http://localhost:5000/api/auth/get-session
// POST --> http://localhost:5000/api/auth/sign-out

// OAuth can be tested in browser via better-auth (not possible to test with postman)
