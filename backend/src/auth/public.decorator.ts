import { SetMetadata } from '@nestjs/common';

export const IS_PUBLIC_KEY = 'isPublic';

/**
 * ログインしていなくても呼べる API に付ける。
 * これが無い API はすべて Authorization: Bearer <token> が必要。
 */
export const Public = () => SetMetadata(IS_PUBLIC_KEY, true);
