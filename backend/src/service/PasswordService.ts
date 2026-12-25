import bcrypt from "bcrypt";


export class PasswordService {
    private static readonly SALT_ROUNDS = Number(process.env.SALT_ROUNDS ?? 10);

    public static async hash(password: string) : Promise<string> {
        return await bcrypt.hash(password, this.SALT_ROUNDS);
    }

    public static async verify(password: string, passwordHash: string): Promise<boolean> {
        return await bcrypt.compare(password, passwordHash);
    }

}
