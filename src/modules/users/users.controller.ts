import { Body, Controller, Get, Param, ParseIntPipe, Post } from '@nestjs/common';
import { UsersService } from './users.service.js';

@Controller('users')
export class UsersController {
  constructor(private readonly usersService: UsersService) {}

  @Get('testing') //path will be localhots:3000/users/testing
  test() {
    return this.usersService.test();
  }

  @Get()
  findAll() {
    //call finall fn in services which calls findall fn in repository 
    // result will come from repository --> services --> conrollers --> frontend
    // reverse in request cycle 
    return this.usersService.findAll();
  }

  @Get(':id')
  findOne(@Param('id', ParseIntPipe) id: number) {
    return this.usersService.findOne(id);
  }

  @Post()
  create(@Body() body: { email: string; name: string }) {
    return this.usersService.create(body);
  }
}