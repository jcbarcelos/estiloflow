import { redirect } from 'next/navigation';
import { extractErrorCode, withNotice } from './errors';

/** Detecta o erro interno de redirecionamento do Next.js para não capturá-lo por engano. */
export function isNextRedirect(e: unknown): boolean {
  return Boolean(e && typeof e === 'object' && 'digest' in e && String((e as { digest?: string }).digest).startsWith('NEXT_REDIRECT'));
}

export interface FormActionOutcome {
  ok?: string;
  path?: string;
}

/**
 * Executa o corpo de uma Server Action de formulário e finaliza com redirect:
 * sucesso → `?ok=<código>`; erro → `?erro=<código>`. O texto amigável é
 * resolvido na página por `Notice`.
 */
export async function runFormAction(
  fallbackPath: string,
  fn: () => Promise<string | void | FormActionOutcome>,
): Promise<never> {
  let okCode: string | undefined;
  let target = fallbackPath;
  try {
    const res = await fn();
    if (typeof res === 'string') {
      okCode = res;
    } else if (res) {
      okCode = res.ok;
      if (res.path) target = res.path;
    }
  } catch (e) {
    if (isNextRedirect(e)) throw e;
    redirect(withNotice(fallbackPath, 'erro', extractErrorCode(e)));
  }
  redirect(okCode ? withNotice(target, 'ok', okCode) : target);
}
