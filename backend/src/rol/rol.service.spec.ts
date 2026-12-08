import { jest, describe, beforeEach, it, expect } from '@jest/globals';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QueryFailedError } from 'typeorm';
import { CreateRolDto } from './dto/create-rol.dto';
import { Rol } from './entities/rol.entity';
import { RolService } from './rol.service';

const ID_EXISTENTE = '550e8400-e29b-41d4-a716-446655440000';
const ID_INEXISTENTE = '00000000-0000-4000-8000-000000000000';
const PG_UNIQUE_VIOLATION = '23505';
const PG_FOREIGN_KEY_VIOLATION = '23503';

function crearRol(): Rol {
  return {
    id_rol: ID_EXISTENTE,
    nombre: 'BIBLIOTECARIO',
    descripcion: 'Gestiona el catálogo y los préstamos',
    estado: true,
  };
}

function crearErrorPg(code: string): QueryFailedError {
  return new QueryFailedError('consulta simulada', [], { code } as Error);
}

describe('RolService', () => {
  let service: RolService;
  let repo: {
    create: jest.Mock<(dto: CreateRolDto) => Rol>;
    save: jest.Mock<(rol: Rol) => Promise<Rol>>;
    find: jest.Mock<() => Promise<Rol[]>>;
    findOneBy: jest.Mock<(where: object) => Promise<Rol | null>>;
    remove: jest.Mock<(rol: Rol) => Promise<Rol>>;
  };

  beforeEach(async () => {
    repo = {
      create: jest.fn(),
      save: jest.fn(),
      find: jest.fn(),
      findOneBy: jest.fn(),
      remove: jest.fn(),
    };
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        RolService,
        { provide: getRepositoryToken(Rol), useValue: repo },
      ],
    }).compile();
    service = module.get(RolService);
  });

  it('C01: crea y guarda un rol', async () => {
    // ARRANGE
    const rol = crearRol();
    const dto: CreateRolDto = {
      nombre: rol.nombre,
      descripcion: rol.descripcion ?? undefined,
    };
    repo.create.mockReturnValue(rol);
    repo.save.mockResolvedValue(rol);

    // ACT
    const resultado = await service.create(dto);

    // ASSERT
    expect(repo.create).toHaveBeenCalledWith(dto);
    expect(repo.save).toHaveBeenCalledWith(rol);
    expect(resultado).toEqual(rol);
  });

  it('C02: rechaza un nombre de rol duplicado', async () => {
    // ARRANGE
    repo.create.mockReturnValue(crearRol());
    repo.save.mockRejectedValue(crearErrorPg(PG_UNIQUE_VIOLATION));

    // ACT
    const accion = service.create({ nombre: 'BIBLIOTECARIO' });

    // ASSERT
    await expect(accion).rejects.toThrow(ConflictException);
    expect(repo.save).toHaveBeenCalledTimes(1);
  });

  it('C03: lista los roles registrados', async () => {
    // ARRANGE
    const roles = [crearRol()];
    repo.find.mockResolvedValue(roles);

    // ACT
    const resultado = await service.findAll();

    // ASSERT
    expect(repo.find).toHaveBeenCalledTimes(1);
    expect(resultado).toEqual(roles);
  });

  it('C04: devuelve una lista vacía si no hay roles', async () => {
    // ARRANGE
    repo.find.mockResolvedValue([]);

    // ACT
    const resultado = await service.findAll();

    // ASSERT
    expect(resultado).toEqual([]);
  });

  it('C05: devuelve el rol de un ID existente', async () => {
    // ARRANGE
    const rol = crearRol();
    repo.findOneBy.mockResolvedValue(rol);

    // ACT
    const resultado = await service.findOne(ID_EXISTENTE);

    // ASSERT
    expect(repo.findOneBy).toHaveBeenCalledWith({ id_rol: ID_EXISTENTE });
    expect(resultado).toBe(rol);
  });

  it('C06: rechaza un ID que no existe', async () => {
    // ARRANGE
    repo.findOneBy.mockResolvedValue(null);

    // ACT
    const accion = service.findOne(ID_INEXISTENTE);

    // ASSERT
    await expect(accion).rejects.toThrow(NotFoundException);
    expect(repo.findOneBy).toHaveBeenCalledWith({ id_rol: ID_INEXISTENTE });
  });

  it('C07: actualiza solo los campos enviados', async () => {
    // ARRANGE
    repo.findOneBy.mockResolvedValue(crearRol());
    repo.save.mockImplementation((rol) => Promise.resolve(rol));

    // ACT
    const resultado = await service.update(ID_EXISTENTE, {
      descripcion: 'Atiende préstamos',
    });

    // ASSERT
    expect(resultado.descripcion).toBe('Atiende préstamos');
    expect(resultado.nombre).toBe('BIBLIOTECARIO');
    expect(repo.save).toHaveBeenCalledTimes(1);
  });

  it('C08: no actualiza un ID que no existe', async () => {
    // ARRANGE
    repo.findOneBy.mockResolvedValue(null);

    // ACT
    const accion = service.update(ID_INEXISTENTE, { estado: false });

    // ASSERT
    await expect(accion).rejects.toThrow(NotFoundException);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('C09: elimina un rol existente', async () => {
    // ARRANGE
    const rol = crearRol();
    repo.findOneBy.mockResolvedValue(rol);
    repo.remove.mockResolvedValue(rol);

    // ACT
    await service.remove(ID_EXISTENTE);

    // ASSERT
    expect(repo.remove).toHaveBeenCalledWith(rol);
  });

  it('C10: no elimina un rol asignado a usuarios', async () => {
    // ARRANGE
    repo.findOneBy.mockResolvedValue(crearRol());
    repo.remove.mockRejectedValue(crearErrorPg(PG_FOREIGN_KEY_VIOLATION));

    // ACT
    const accion = service.remove(ID_EXISTENTE);

    // ASSERT
    await expect(accion).rejects.toThrow(ConflictException);
  });

  it('C11: propaga un error de base de datos distinto de unicidad', async () => {
    // ARRANGE
    repo.create.mockReturnValue(crearRol());
    repo.save.mockRejectedValue(new Error('conexion perdida'));

    // ACT
    const accion = service.create({ nombre: 'LECTOR' });

    // ASSERT
    await expect(accion).rejects.toThrow('conexion perdida');
  });

  it('C12: propaga un error de eliminación distinto de clave foránea', async () => {
    // ARRANGE
    repo.findOneBy.mockResolvedValue(crearRol());
    repo.remove.mockRejectedValue(crearErrorPg('57014'));

    // ACT
    const accion = service.remove(ID_EXISTENTE);

    // ASSERT
    await expect(accion).rejects.toBeInstanceOf(QueryFailedError);
    await expect(accion).rejects.not.toBeInstanceOf(ConflictException);
  });
});
