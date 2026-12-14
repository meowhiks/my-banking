import {Query, Repository} from 'framework';

export interface UserRow {
    id: number;
    name: string;
    email: string;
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
