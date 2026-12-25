import {Component} from 'framework';
import {UserRepository, UserRow} from '../repository/UserRepository.js';
import {ConflictError} from "../errors/HttpErrors.js";

@Component()
export class UserService {
    constructor(private readonly userRepository: UserRepository) {
    }

    findAll(): Promise<UserRow[]> {
        return this.userRepository.findAll();
    }

    findById(id: number): Promise<UserRow | null> {
        return this.userRepository.findById(id);
    }

    findByEmail(email: string): Promise<UserRow | null> {
        return this.userRepository.findByEmail(email);
    }

    async create(name: string, email: string, passwordHash: string): Promise<UserRow> {

        if (( await this.userRepository.findByEmail(email)) != null) {
            throw new ConflictError("Email already used");
        }

        const user = await this.userRepository.create(name, email, passwordHash);
        if (!user) {
            throw new Error("Cannot create user");
        }

        return user;


    }
}
