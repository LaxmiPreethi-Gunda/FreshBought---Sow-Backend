import { Controller } from '@nestjs/common';

@Controller('auth')
export class AuthController {}

//Handled by better auth

// POST --> localhost:5000/api/auth/sign-up/email  
// GET --> loclhoast:5000/api/auth/get-session 
// POST --> locahost:5000/api/auth/sign-out
