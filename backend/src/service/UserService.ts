import { Component } from 'framework';
import { UserRepository, UserRow } from '../repository/UserRepository.js';

@Component()
export class UserService {
    constructor(private readonly users: UserRepository) {}

    findAll(): Promise<UserRow[]> {
        return this.users.findAll();
    }

    findById(id: number): Promise<UserRow | null> {
        return this.users.findById(id);
    }

    create(name: string, email: string): Promise<UserRow | null> {
        return this.users.create(name, email);
    }
}
