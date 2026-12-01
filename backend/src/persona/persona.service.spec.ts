import { jest, describe, beforeEach, it, expect } from '@jest/globals';
import { ConflictException, NotFoundException } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { getRepositoryToken } from '@nestjs/typeorm';
import { QueryFailedError } from 'typeorm';
import { CreatePersonaDto } from './dto/create-persona.dto';
import { Persona } from './entities/persona.entity';
import { PersonaService } from './persona.service';

const ID_EXISTENTE = '550e8400-e29b-41d4-a716-446655440000';
const ID_INEXISTENTE = '00000000-0000-4000-8000-000000000000';

function crearPersona(): Persona {
  return {
    id_persona: ID_EXISTENTE,
    nombres: 'Ana',
    apellidos: 'Perez',
    identificacion: 'PRUEBA-001',
    correo: 'ana.prueba@example.com',
    telefono: '0991234567',
    estado: true,
  };
}

const PG_UNIQUE_VIOLATION = '23505';
const PG_FOREIGN_KEY_VIOLATION = '23503';

function crearErrorPg(code: string): QueryFailedError {
  return new QueryFailedError('consulta simulada', [], { code } as Error);
}

describe('PersonaService', () => {
  let service: PersonaService;
  let repo: {
    create: jest.Mock<(dto: CreatePersonaDto) => Persona>;
    save: jest.Mock<(persona: Persona) => Promise<Persona>>;
    find: jest.Mock<() => Promise<Persona[]>>;
    findOneBy: jest.Mock<(where: object) => Promise<Persona | null>>;
    remove: jest.Mock<(persona: Persona) => Promise<Persona>>;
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
        PersonaService,
        { provide: getRepositoryToken(Persona), useValue: repo },
      ],
    }).compile();
    service = module.get(PersonaService);
  });

  it('C01: crea y guarda una persona', async () => {
    // ARRANGE
    const persona = crearPersona();
    const dto: CreatePersonaDto = {
      nombres: persona.nombres,
      apellidos: persona.apellidos,
      identificacion: persona.identificacion,
      correo: persona.correo,
      telefono: persona.telefono ?? undefined,
    };
    repo.create.mockReturnValue(persona);
    repo.save.mockResolvedValue(persona);

    // ACT
    const resultado = await service.create(dto);

    // ASSERT
    expect(repo.create).toHaveBeenCalledWith(dto);
    expect(repo.save).toHaveBeenCalledWith(persona);
    expect(resultado).toEqual(persona);
  });

  it('C02: rechaza una identificación duplicada', async () => {
    // ARRANGE
    const persona = crearPersona();
    repo.create.mockReturnValue(persona);
    repo.save.mockRejectedValue(crearErrorPg(PG_UNIQUE_VIOLATION));

    // ACT
    const accion = service.create(persona);

    // ASSERT
    await expect(accion).rejects.toThrow(ConflictException);
    expect(repo.save).toHaveBeenCalledTimes(1);
  });

  it('C03: lista las personas registradas', async () => {
    // ARRANGE
    const personas = [crearPersona()];
    repo.find.mockResolvedValue(personas);

    // ACT
    const resultado = await service.findAll();

    // ASSERT
    expect(repo.find).toHaveBeenCalledTimes(1);
    expect(resultado).toEqual(personas);
  });

  it('C04: devuelve una lista vacía si no hay personas', async () => {
    // ARRANGE
    repo.find.mockResolvedValue([]);

    // ACT
    const resultado = await service.findAll();

    // ASSERT
    expect(resultado).toEqual([]);
  });

  it('C05: devuelve la persona de un ID existente', async () => {
    // ARRANGE
    const persona = crearPersona();
    repo.findOneBy.mockResolvedValue(persona);

    // ACT
    const resultado = await service.findOne(ID_EXISTENTE);

    // ASSERT
    expect(repo.findOneBy).toHaveBeenCalledWith({ id_persona: ID_EXISTENTE });
    expect(resultado).toBe(persona);
  });

  it('C06: rechaza un ID que no existe', async () => {
    // ARRANGE
    repo.findOneBy.mockResolvedValue(null);

    // ACT
    const accion = service.findOne(ID_INEXISTENTE);

    // ASSERT
    await expect(accion).rejects.toThrow(NotFoundException);
    expect(repo.findOneBy).toHaveBeenCalledWith({ id_persona: ID_INEXISTENTE });
  });

  it('C07: actualiza solo los campos enviados', async () => {
    // ARRANGE
    repo.findOneBy.mockResolvedValue(crearPersona());
    repo.save.mockImplementation((persona) => Promise.resolve(persona));

    // ACT
    const resultado = await service.update(ID_EXISTENTE, {
      telefono: '0987654321',
    });

    // ASSERT
    expect(resultado.telefono).toBe('0987654321');
    expect(resultado.nombres).toBe('Ana');
    expect(repo.save).toHaveBeenCalledTimes(1);
  });

  it('C08: no actualiza un ID que no existe', async () => {
    // ARRANGE
    repo.findOneBy.mockResolvedValue(null);

    // ACT
    const accion = service.update(ID_INEXISTENTE, { telefono: '0987654321' });

    // ASSERT
    await expect(accion).rejects.toThrow(NotFoundException);
    expect(repo.save).not.toHaveBeenCalled();
  });

  it('C09: elimina una persona existente', async () => {
    // ARRANGE
    const persona = crearPersona();
    repo.findOneBy.mockResolvedValue(persona);
    repo.remove.mockResolvedValue(persona);

    // ACT
    await service.remove(ID_EXISTENTE);

    // ASSERT
    expect(repo.remove).toHaveBeenCalledWith(persona);
  });

  it('C10: no elimina una persona con usuario asociado', async () => {
    // ARRANGE
    repo.findOneBy.mockResolvedValue(crearPersona());
    repo.remove.mockRejectedValue(crearErrorPg(PG_FOREIGN_KEY_VIOLATION));

    // ACT
    const accion = service.remove(ID_EXISTENTE);

    // ASSERT
    await expect(accion).rejects.toThrow(ConflictException);
  });

  // C11 y C12 se agregaron tras el primer reporte de cobertura (ramas 66,66 %).
  it('C11: propaga un error de base de datos distinto de unicidad', async () => {
    // ARRANGE
    repo.create.mockReturnValue(crearPersona());
    repo.save.mockRejectedValue(new Error('conexion perdida'));

    // ACT
    const accion = service.create(crearPersona());

    // ASSERT
    await expect(accion).rejects.toThrow('conexion perdida');
  });

  it('C12: propaga un error de eliminación distinto de clave foránea', async () => {
    // ARRANGE
    repo.findOneBy.mockResolvedValue(crearPersona());
    repo.remove.mockRejectedValue(crearErrorPg('57014'));

    // ACT
    const accion = service.remove(ID_EXISTENTE);

    // ASSERT
    await expect(accion).rejects.toBeInstanceOf(QueryFailedError);
    await expect(accion).rejects.not.toBeInstanceOf(ConflictException);
  });
});
