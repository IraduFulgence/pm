import { Injectable, ConflictException,NotFoundException } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { User } from './entities/user.entity.js';
import { Role } from './enums/role.enum.js';
import * as bcrypt from 'bcrypt';

@Injectable()
export class UsersService {
    constructor(
        @InjectRepository(User)
        private readonly userRepository: Repository<User>
    ){}
    // find user by email
    async findByEmail(email: string): Promise<User | null> {
        return this.userRepository.findOne({where:{email}});
    }
    
    // find user by id
    async findById(id: string): Promise<User | null> {
        const user = await this.userRepository.findOne({where:{id}});

        if (!user) {
            throw new NotFoundException(`User with ID ${id} not found`);
        }
        return user;
    }
    // find all users
    async findAll(): Promise<User[]>{
        return this.userRepository.find({order:{createdAt:'DESC'}});
    }

    async findByEmailWithPassword(email: string): Promise<User | null> {
  return this.userRepository
    .createQueryBuilder('user')
    .addSelect('user.password')
    .where('user.email = :email', { email })
    .getOne();
}

    // create user
    async create(data:{
        email: string;
        name: string;
        phone: string;
        password: string;
        role?: Role;
    }): Promise<User>{
        const existing = await this.findByEmail(data.email);
        if(existing){
            throw new ConflictException(`User with email ${data.email} already exists`);
        }
        const hashedPassword = await bcrypt.hash(data.password, 10);
        const user = this.userRepository.create({
            email: data.email,
            name: data.name,
            phone: data.phone,
            password: hashedPassword,
            role: data.role ?? Role.STAFF,
        });
        return this.userRepository.save(user);  
    }
}
