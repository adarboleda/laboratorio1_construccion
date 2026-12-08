import { jest, describe, it, expect } from '@jest/globals';
import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { DataSource, Repository } from 'typeorm';
import { Usuario } from './entities/usuario.entity';
import { JwtStrategy } from './jwt.strategy';

const cuenta = {
  id_usuario: 'u-1',
  username: 'ana.prueba',
  estado: true,
  correo_verificado: true,
};

function estrategiaCon(usuario: object | null): JwtStrategy {
  const config = { getOrThrow: () => 'clave-solo-de-pruebas' };
  const usuarios = {
    findOneBy: jest
      .fn<() => Promise<object | null>>()
      .mockResolvedValue(usuario),
  };
  const db = {
    query: jest
      .fn<() => Promise<object[]>>()
      .mockResolvedValue([{ nombre: 'LECTOR' }]),
  };
  return new JwtStrategy(
    config as unknown as ConfigService,
    usuarios as unknown as Repository<Usuario>,
    db as unknown as DataSource,
  );
}

describe('JwtStrategy', () => {
  it('J01: devuelve el usuario con sus roles actuales', async () => {
    const resultado = await estrategiaCon(cuenta).validate({ sub: 'u-1' });

    expect(resultado).toEqual({
      id_usuario: 'u-1',
      username: 'ana.prueba',
      roles: ['LECTOR'],
    });
  });

  it('J05: rechaza un token sin sub', async () => {
    await expect(estrategiaCon(cuenta).validate({})).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it.each([
    ['J02: usuario eliminado', null],
    ['J03: cuenta inactiva', { ...cuenta, estado: false }],
    ['J04: correo sin verificar', { ...cuenta, correo_verificado: false }],
  ])('%s', async (_nombre, usuario) => {
    await expect(
      estrategiaCon(usuario).validate({ sub: 'u-1' }),
    ).rejects.toThrow(UnauthorizedException);
  });
});
