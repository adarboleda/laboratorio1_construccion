import {
  describe,
  beforeAll,
  beforeEach,
  afterAll,
  it,
  expect,
} from '@jest/globals';
import { ConflictException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { TypeOrmModule, getRepositoryToken } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { RolService } from './rol.service';
import { Rol } from './entities/rol.entity';
import { CreateRolDto } from './dto/create-rol.dto';

describe('RolService - Integracion', () => {
  let modulo: TestingModule;
  let service: RolService;
  let repo: Repository<Rol>;

  // Datos de prueba
  const ejemplo = (): CreateRolDto => ({
    nombre: 'BIBLIOTECARIO',
    descripcion: 'Gestiona los prestamos',
    estado: true,
  });

  // Configuracion del entorno de pruebas
  beforeAll(async () => {
    const password = process.env.DB_TEST_PASSWORD;

    if (!password) {
      throw new Error('Falta DB_TEST_PASSWORD');
    }

    modulo = await Test.createTestingModule({
      imports: [
        TypeOrmModule.forRoot({
          type: 'postgres',
          host: '127.0.0.1',
          port: 5435,
          username: 'biblioteca_test',
          password,
          database: 'biblioteca_test_db',
          entities: [Rol],
          synchronize: true,
          retryAttempts: 1,
        }),
        TypeOrmModule.forFeature([Rol]),
      ],
      providers: [RolService],
    }).compile();

    service = modulo.get<RolService>(RolService);
    repo = modulo.get<Repository<Rol>>(getRepositoryToken(Rol));
  }, 30000);

  // Limpiar la tabla antes de cada caso
  beforeEach(async () => {
    await repo.clear();
  });

  // Cerrar la conexion
  afterAll(async () => {
    if (modulo) {
      await modulo.close();
    }
  });

  // I01: Escenario positivo
  it('I01: guarda rol en PostgreSQL', async () => {
    const dto = ejemplo();
    const resultado = await service.create(dto);
    const guardado = await repo.findOneBy({ id_rol: resultado.id_rol });

    expect(resultado.id_rol).toBeDefined();
    expect(guardado).not.toBeNull();
    expect(guardado).toMatchObject(dto);
    expect(await repo.count()).toBe(1);
  });

  // I02: Escenario negativo
  it('I02: error por nombre de rol duplicado', async () => {
    const dto = ejemplo();

    await service.create(dto);

    const duplicado = { ...dto, descripcion: 'Otra descripcion' };

    // El servicio traduce el error 23505 (UNIQUE) de PostgreSQL a 409 Conflict
    await expect(service.create(duplicado)).rejects.toThrow(ConflictException);

    expect(await repo.count()).toBe(1);
  });
});
