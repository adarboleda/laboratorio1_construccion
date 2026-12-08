import { jest, describe, beforeEach, it, expect } from '@jest/globals';
import {
  BadRequestException,
  ConflictException,
  UnauthorizedException,
} from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { hashSync } from 'bcryptjs';
import { DataSource, Repository } from 'typeorm';
import { Persona } from '../persona/entities/persona.entity';
import { AuthService } from './auth.service';
import { CodigoService } from './codigo.service';
import { Usuario } from './entities/usuario.entity';
import { MailService } from './mail.service';

const PASSWORD = 'ClaveSegura2026!';
const CODIGO = '123456';
const registro = {
  nombres: 'Ana',
  apellidos: 'Prueba',
  identificacion: '9900000001',
  correo: 'ana@example.test',
  username: 'ana.prueba',
  password: PASSWORD,
};
const codigo = new CodigoService({
  getOrThrow: () => 'semilla-solo-de-pruebas',
} as unknown as ConfigService);

type Fn = jest.Mock<(...args: any[]) => any>;
const fn = (): Fn => jest.fn<(...args: any[]) => any>();

describe('AuthService', () => {
  let manager: Record<
    'findOne' | 'query' | 'create' | 'save' | 'update' | 'getRepository',
    Fn
  >;
  let usuarios: { findOneBy: Fn };
  let db: { transaction: Fn; query: Fn };
  let mail: { enviarCodigo: Fn };
  let jwt: { signAsync: Fn };
  let service: AuthService;

  const usuario = (cambios: Partial<Usuario> = {}): Usuario => ({
    id_usuario: 'u-1',
    id_persona: 'p-1',
    username: 'ana.prueba',
    password_hash: hashSync(PASSWORD, 4),
    estado: true,
    fecha_creacion: new Date(),
    correo_verificado: true,
    ...cambios,
  });

  const verificacion = (cambios: object = {}) => ({
    codigo_hash: codigo.resumen(CODIGO),
    vence_en: new Date(Date.now() + 60_000),
    intentos: 0,
    usado: false,
    ...cambios,
  });

  const simularBusqueda = (resultado: unknown) => {
    const consulta: Record<string, Fn> = {
      where: fn(),
      orderBy: fn(),
      setLock: fn(),
      getOne: fn(),
    };
    consulta.where.mockReturnValue(consulta);
    consulta.orderBy.mockReturnValue(consulta);
    consulta.setLock.mockReturnValue(consulta);
    consulta.getOne.mockResolvedValue(resultado);
    manager.getRepository.mockReturnValue({
      createQueryBuilder: () => consulta,
    });
    return consulta;
  };

  beforeEach(() => {
    manager = {
      findOne: fn().mockResolvedValue(null),
      query: fn().mockResolvedValue([{ id_rol: 'r-lector' }]),
      create: fn().mockImplementation((_entidad, datos) => datos),
      save: fn().mockImplementation((entidad, datos) => ({
        ...(datos ?? entidad),
        id_persona: 'p-1',
        id_usuario: 'u-1',
      })),
      update: fn(),
      getRepository: fn(),
    };
    usuarios = { findOneBy: fn() };
    db = {
      transaction: fn().mockImplementation((trabajo) => trabajo(manager)),
      query: fn().mockResolvedValue([]),
    };
    mail = { enviarCodigo: fn().mockResolvedValue(undefined) };
    jwt = { signAsync: fn().mockResolvedValue('a.b.c') };
    service = new AuthService(
      db as unknown as DataSource,
      usuarios as unknown as Repository<Usuario>,
      jwt as unknown as JwtService,
      codigo,
      mail as unknown as MailService,
    );
  });

  describe('registrar', () => {
    it('R01: guarda persona, usuario, rol y verificación en la transacción', async () => {
      const resultado = await service.registrar(registro);

      expect(db.transaction).toHaveBeenCalledTimes(1);
      expect(manager.save).toHaveBeenCalledTimes(4);
      expect(resultado).toMatchObject({
        id_usuario: 'u-1',
        correo_enviado: true,
      });
    });

    it('R02: no guarda la contraseña en texto plano', async () => {
      await service.registrar(registro);

      const [, datos] = manager.save.mock.calls[1];
      expect(datos.password_hash).not.toBe(PASSWORD);
      expect(datos.password_hash).toMatch(/^\$2[aby]\$12\$/);
    });

    it('R03: rechaza una identificación ya registrada', async () => {
      manager.findOne.mockResolvedValueOnce({ id_persona: 'p-0' });

      await expect(service.registrar(registro)).rejects.toThrow(
        ConflictException,
      );
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('R04: rechaza un nombre de usuario ocupado', async () => {
      manager.findOne.mockImplementation((entidad) =>
        entidad === Persona ? null : { id_usuario: 'u-0' },
      );

      await expect(service.registrar(registro)).rejects.toThrow(
        'Nombre de usuario no disponible',
      );
    });

    it('R05: falla si no existe el rol LECTOR', async () => {
      manager.query.mockResolvedValue([]);

      await expect(service.registrar(registro)).rejects.toThrow(
        BadRequestException,
      );
    });

    it('R06: convierte la violación de unicidad en 409', async () => {
      db.transaction.mockRejectedValue({ code: '23505' });

      await expect(service.registrar(registro)).rejects.toThrow(
        ConflictException,
      );
    });

    it('R07: propaga cualquier otro error de la base', async () => {
      db.transaction.mockRejectedValue(new Error('conexion perdida'));

      await expect(service.registrar(registro)).rejects.toThrow(
        'conexion perdida',
      );
      expect(mail.enviarCodigo).not.toHaveBeenCalled();
    });

    it('R08: la cuenta queda creada aunque falle el correo', async () => {
      mail.enviarCodigo.mockRejectedValue(new Error('SMTP caído'));

      const resultado = await service.registrar(registro);

      expect(resultado.correo_enviado).toBe(false);
    });
  });

  describe('reenviar', () => {
    it('E01: no revela si la cuenta no existe', async () => {
      usuarios.findOneBy.mockResolvedValue(null);

      const resultado = await service.reenviar('nadie');

      expect(resultado.mensaje).toContain('Si la cuenta está pendiente');
      expect(db.transaction).not.toHaveBeenCalled();
    });

    it('E02: invalida el código anterior y envía uno nuevo', async () => {
      usuarios.findOneBy.mockResolvedValue(
        usuario({ correo_verificado: false }),
      );
      manager.findOne.mockResolvedValue({ correo: registro.correo });

      await service.reenviar(registro.username);

      expect(manager.update).toHaveBeenCalledTimes(1);
      expect(mail.enviarCodigo).toHaveBeenCalledWith(
        registro.correo,
        expect.stringMatching(/^\d{6}$/),
      );
    });
  });

  describe('verificar', () => {
    const dto = { username: registro.username, codigo: CODIGO };

    beforeEach(() => {
      manager.findOne.mockResolvedValue(usuario({ correo_verificado: false }));
    });

    it('V01: el código correcto activa la cuenta', async () => {
      const fila = verificacion();
      const consulta = simularBusqueda(fila);

      await service.verificar(dto);

      expect(fila.usado).toBe(true);
      expect(consulta.setLock).toHaveBeenCalledWith('pessimistic_write');
      expect(manager.save).toHaveBeenCalledWith(
        expect.objectContaining({ correo_verificado: true }),
      );
    });

    it('V02: un código incorrecto suma un intento', async () => {
      const fila = verificacion();
      simularBusqueda(fila);

      await expect(
        service.verificar({ ...dto, codigo: '000000' }),
      ).rejects.toThrow(BadRequestException);
      expect(fila.intentos).toBe(1);
    });

    it.each([
      ['V03: sin códigos pendientes', null],
      ['V04: código caducado', verificacion({ vence_en: new Date(0) })],
      ['V05: cinco intentos agotados', verificacion({ intentos: 5 })],
    ])('%s', async (_nombre, fila) => {
      simularBusqueda(fila);

      await expect(service.verificar(dto)).rejects.toThrow(BadRequestException);
      expect(manager.save).not.toHaveBeenCalled();
    });

    it('V06: usuario inexistente', async () => {
      manager.findOne.mockResolvedValue(null);

      await expect(service.verificar(dto)).rejects.toThrow(BadRequestException);
    });
  });

  describe('login', () => {
    const dto = { username: registro.username, password: PASSWORD };

    it('L01: devuelve un JWT con credenciales válidas', async () => {
      usuarios.findOneBy.mockResolvedValue(usuario());

      const resultado = await service.login(dto);

      expect(resultado).toEqual({
        access_token: 'a.b.c',
        token_type: 'Bearer',
      });
      expect(jwt.signAsync).toHaveBeenCalledWith({
        sub: 'u-1',
        username: 'ana.prueba',
      });
    });

    it.each([
      ['L02: usuario inexistente', null, PASSWORD],
      ['L03: contraseña incorrecta', usuario(), 'Incorrecta2026'],
      ['L04: cuenta inactiva', usuario({ estado: false }), PASSWORD],
      [
        'L05: correo sin verificar',
        usuario({ correo_verificado: false }),
        PASSWORD,
      ],
    ])('%s', async (_nombre, cuenta, password) => {
      usuarios.findOneBy.mockResolvedValue(cuenta);

      await expect(service.login({ ...dto, password })).rejects.toThrow(
        UnauthorizedException,
      );
      expect(jwt.signAsync).not.toHaveBeenCalled();
    });
  });

  it('A01: el listado de usuarios no consulta contraseñas ni códigos', async () => {
    await service.listarUsuarios();

    const [sql] = db.query.mock.calls[0];
    expect(sql).not.toMatch(/password_hash|codigo_hash/);
  });
});
