import {Query, Repository} from 'framework';

export interface UserRow {
    id: number;
    name: string;
    email: string;
}

/**
 * Abstract repository: no method bodies.
 * Framework creates a proxy instance; call methods on the injected instance
 * (e.g. `this.users.findById(1)`), not on the class itself.
 *
 * Note: TypeScript forbids decorators on abstract methods, so @Query is applied
 * to abstract property signatures instead.
 */
@Repository()
export abstract class UserRepository {
    @Query('SELECT * FROM users WHERE id = :id', {single: true})
    abstract findById: (id: number) => Promise<UserRow | null>;

    @Query('SELECT * FROM users ORDER BY id')
    abstract findAll: () => Promise<UserRow[]>;

    @Query(
        'INSERT INTO users (name, email) VALUES (:name, :email) RETURNING *',
        {single: true}
    )
    abstract create: (name: string, email: string) => Promise<UserRow | null>;
}
