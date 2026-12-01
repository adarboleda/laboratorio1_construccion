import { Test, TestingModule } from '@nestjs/testing';
import { PersonaController } from './persona.controller';
import { PersonaService } from './persona.service';

const ID = '3f2b8c1e-5d4a-4e7b-9c2d-1a2b3c4d5e6f';

describe('PersonaController', () => {
  let controller: PersonaController;
  const service = {
    create: jest.fn(),
    findAll: jest.fn(),
    findOne: jest.fn(),
    update: jest.fn(),
    remove: jest.fn(),
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      controllers: [PersonaController],
      providers: [{ provide: PersonaService, useValue: service }],
    }).compile();
    controller = module.get(PersonaController);
  });

  it('create delega en el servicio', async () => {
    const dto = {
      nombres: 'Ana',
      apellidos: 'Perez',
      identificacion: 'PRUEBA-001',
      correo: 'ana.prueba@example.com',
    };
    service.create.mockResolvedValue({ id_persona: ID, ...dto });

    await expect(controller.create(dto)).resolves.toMatchObject(dto);
    expect(service.create).toHaveBeenCalledWith(dto);
  });

  it('findAll delega en el servicio', async () => {
    service.findAll.mockResolvedValue([]);

    await expect(controller.findAll()).resolves.toEqual([]);
  });

  it('findOne pasa el UUID sin convertirlo', async () => {
    service.findOne.mockResolvedValue({ id_persona: ID });

    await controller.findOne(ID);

    expect(service.findOne).toHaveBeenCalledWith(ID);
  });

  it('update pasa el UUID y los cambios', async () => {
    service.update.mockResolvedValue({ id_persona: ID });

    await controller.update(ID, { telefono: '0987654321' });

    expect(service.update).toHaveBeenCalledWith(ID, { telefono: '0987654321' });
  });

  it('remove pasa el UUID', async () => {
    service.remove.mockResolvedValue(undefined);

    await controller.remove(ID);

    expect(service.remove).toHaveBeenCalledWith(ID);
  });
});
