import {Query, Repository} from 'framework';

export interface UserRow {
    id: number;
    name: string;
    email: string;
    passwordHash: string;
}

/**
 * Abstract-репозиторий: без тел методов.
 * Фреймворк создаёт proxy-инстанс; вызывайте методы у внедрённого экземпляра
 * (например `this.users.findById(1)`), а не у самого класса.
 *
 * Важно: TypeScript запрещает декораторы на abstract-методах,
 * поэтому @Query вешается на abstract property-сигнатуры.
 */
@Repository()
export abstract class UserRepository {
    @Query(
        'SELECT id, name, email, "passwordHash" FROM users WHERE id = :id',
        {single: true}
    )
    abstract findById: (id: number) => Promise<UserRow | null>;

    @Query('SELECT id, name, email, "passwordHash" FROM users ORDER BY id')
    abstract findAll: () => Promise<UserRow[]>;

    @Query(
        'SELECT id, name, email, "passwordHash" FROM users u WHERE u.email = :email',
        {single: true}
    )
    abstract findByEmail: (email: string) => Promise<UserRow | null>;

    @Query(
        'INSERT INTO users (name, email, "passwordHash") VALUES (:name, :email, :passwordHash) RETURNING id, name, email, "passwordHash"',
        {single: true}
    )
    abstract create: (name: string, email: string, passwordHash: string) => Promise<UserRow | null>;

}
