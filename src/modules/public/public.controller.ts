import { Controller } from '@nestjs/common';
import { AllowAnonymous, OptionalAuth } from '@thallesp/nestjs-better-auth';

@Controller('public')
@AllowAnonymous() // this ensuress that better-auth global auth does not run 
export class PublicController {}

//@OptionalAuth() use this where auth is optional otherwise @AllowAnonymous is fine