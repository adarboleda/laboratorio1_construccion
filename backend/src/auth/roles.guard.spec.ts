import { describe, it, expect } from '@jest/globals';
import { ExecutionContext, ForbiddenException } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RolesGuard } from './roles.guard';

function guardCon(permitidos: string[] | undefined): RolesGuard {
  return new RolesGuard({
    getAllAndOverride: () => permitidos,
  } as unknown as Reflector);
}

function contextoCon(roles?: string[]): ExecutionContext {
  const user = roles && { roles };
  return {
    getHandler: () => null,
    getClass: () => null,
    switchToHttp: () => ({ getRequest: () => ({ user }) }),
  } as unknown as ExecutionContext;
}

describe('RolesGuard', () => {
  it('G01: permite la ruta que no exige roles', () => {
    expect(guardCon(undefined).canActivate(contextoCon())).toBe(true);
  });

  it('G02: permite al usuario con el rol exigido', () => {
    const guard = guardCon(['ADMINISTRADOR']);

    expect(guard.canActivate(contextoCon(['ADMINISTRADOR']))).toBe(true);
  });

  it.each([
    ['G03: rol insuficiente', ['LECTOR']],
    ['G04: sin usuario autenticado', undefined],
  ])('%s', (_nombre, roles) => {
    const guard = guardCon(['ADMINISTRADOR']);

    expect(() => guard.canActivate(contextoCon(roles))).toThrow(
      ForbiddenException,
    );
  });
});
