import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { CreateRolDto } from './dto/create-rol.dto';
import { UpdateRolDto } from './dto/update-rol.dto';
import { Rol } from './entities/rol.entity';

const PG_UNIQUE_VIOLATION = '23505';
const PG_FOREIGN_KEY_VIOLATION = '23503';

@Injectable()
export class RolService {
  constructor(
    @InjectRepository(Rol)
    private readonly rolRepository: Repository<Rol>,
  ) {}

  async create(createRolDto: CreateRolDto): Promise<Rol> {
    const rol = this.rolRepository.create(createRolDto);
    return this.guardar(rol);
  }

  findAll(): Promise<Rol[]> {
    return this.rolRepository.find({ order: { nombre: 'ASC' } });
  }

  async findOne(id: string): Promise<Rol> {
    const rol = await this.rolRepository.findOneBy({ id_rol: id });
    if (!rol) {
      throw new NotFoundException(`Rol ${id} no encontrado`);
    }
    return rol;
  }

  async update(id: string, updateRolDto: UpdateRolDto): Promise<Rol> {
    const rol = await this.findOne(id);
    Object.assign(rol, updateRolDto);
    return this.guardar(rol);
  }

  async remove(id: string): Promise<void> {
    const rol = await this.findOne(id);
    try {
      await this.rolRepository.remove(rol);
    } catch (error) {
      if (this.codigoPg(error) === PG_FOREIGN_KEY_VIOLATION) {
        throw new ConflictException(
          'El rol está asignado a usuarios y no puede eliminarse',
        );
      }
      throw error;
    }
  }

  private async guardar(rol: Rol): Promise<Rol> {
    try {
      return await this.rolRepository.save(rol);
    } catch (error) {
      if (this.codigoPg(error) === PG_UNIQUE_VIOLATION) {
        throw new ConflictException('Ya existe un rol con ese nombre');
      }
      throw error;
    }
  }

  private codigoPg(error: unknown): string | undefined {
    if (!(error instanceof QueryFailedError)) return undefined;
    return (error.driverError as { code?: string } | undefined)?.code;
  }
}
