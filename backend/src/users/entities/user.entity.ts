import { Entity,PrimaryGeneratedColumn, Column,
    CreateDateColumn, UpdateDateColumn, Index
 } from "typeorm";

 import { Role } from "../enums/role.enum.js";

 @Entity('users')
 export class User{
    @PrimaryGeneratedColumn('uuid')
    id: string;

    @Column({type:'varchar',length:100})
    @Index({unique:true})
    email: string;

    @Column({type:'varchar',length:100})
    name: string;

    @Column({type:'varchar',length:100})
    // unique
    @Index({unique:true})
    phone: string;

    @Column({type:'varchar',length:100, select:false})
    password: string;

    @Column({type:'enum', enum: Role, default: Role.STAFF})
    role: Role;

    @Column({type:'boolean', default:true})
    isActive: boolean;

    @CreateDateColumn({type:'timestamptz'})
    createdAt: Date;

    @UpdateDateColumn({type:'timestamptz'})
    updatedAt: Date;
 }