import { Injectable } from '@nestjs/common';
import { DatabaseService } from '../database/database.service';

/** アプリに返すユーザー情報（パスワードのハッシュは含めない） */
export type User = {
  id: string;
  email: string;
  username: string;
  name: string;
  avatarUrl: string | null;
  createdAt: string;
};

/** 投稿の作者として他の人にも見せる情報（メールアドレスは出さない） */
export type PublicUser = Pick<User, 'id' | 'username' | 'name' | 'avatarUrl'>;

type UserRow = {
  id: string;
  email: string;
  username: string;
  name: string;
  avatar_url: string | null;
  created_at: Date;
};

type UserRowWithPassword = UserRow & { password_hash: string };

const USER_COLUMNS = 'id, email, username, name, avatar_url, created_at';

const isValidId = (id: string) => /^\d+$/.test(id);

export const toUser = (row: UserRow): User => ({
  id: String(row.id),
  email: row.email,
  username: row.username,
  name: row.name,
  avatarUrl: row.avatar_url,
  createdAt: row.created_at.toISOString(),
});

/** PostgreSQL の一意制約違反のエラーコード */
const UNIQUE_VIOLATION = '23505';

export class DuplicateUserError extends Error {
  constructor(readonly field: 'email' | 'username') {
    super(`duplicate ${field}`);
  }
}

@Injectable()
export class UsersService {
  constructor(private readonly db: DatabaseService) {}

  async findById(id: string): Promise<User | null> {
    if (!isValidId(id)) {
      return null;
    }

    const [row] = await this.db.query<UserRow>(
      `SELECT ${USER_COLUMNS} FROM users WHERE id = $1`,
      [id],
    );
    return row ? toUser(row) : null;
  }

  /** ログイン用。パスワードのハッシュも一緒に返す */
  async findByEmailWithPassword(
    email: string,
  ): Promise<{ user: User; passwordHash: string } | null> {
    const [row] = await this.db.query<UserRowWithPassword>(
      `SELECT ${USER_COLUMNS}, password_hash FROM users
       WHERE lower(email) = lower($1)`,
      [email],
    );
    return row ? { user: toUser(row), passwordHash: row.password_hash } : null;
  }

  async create(data: {
    email: string;
    username: string;
    name: string;
    passwordHash: string;
  }): Promise<User> {
    try {
      const [row] = await this.db.query<UserRow>(
        `INSERT INTO users (email, username, name, password_hash)
         VALUES ($1, $2, $3, $4)
         RETURNING ${USER_COLUMNS}`,
        [data.email, data.username, data.name, data.passwordHash],
      );
      return toUser(row);
    } catch (error) {
      const pgError = error as { code?: string; constraint?: string };

      if (pgError.code === UNIQUE_VIOLATION) {
        throw new DuplicateUserError(
          pgError.constraint?.includes('username') ? 'username' : 'email',
        );
      }

      throw error;
    }
  }
}
