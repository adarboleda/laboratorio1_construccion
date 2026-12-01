import {
  ConflictException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { QueryFailedError, Repository } from 'typeorm';
import { CreatePersonaDto } from './dto/create-persona.dto';
import { UpdatePersonaDto } from './dto/update-persona.dto';
import { Persona } from './entities/persona.entity';

const PG_UNIQUE_VIOLATION = '23505';
const PG_FOREIGN_KEY_VIOLATION = '23503';

@Injectable()
export class PersonaService {
  constructor(
    @InjectRepository(Persona)
    private readonly personaRepository: Repository<Persona>,
  ) {}

  async create(createPersonaDto: CreatePersonaDto): Promise<Persona> {
    const persona = this.personaRepository.create(createPersonaDto);
    return this.guardar(persona);
  }

  findAll(): Promise<Persona[]> {
    return this.personaRepository.find({ order: { apellidos: 'ASC' } });
  }

  async findOne(id: string): Promise<Persona> {
    const persona = await this.personaRepository.findOneBy({ id_persona: id });
    if (!persona) {
      throw new NotFoundException(`Persona ${id} no encontrada`);
    }
    return persona;
  }

  async update(
    id: string,
    updatePersonaDto: UpdatePersonaDto,
  ): Promise<Persona> {
    const persona = await this.findOne(id);
    Object.assign(persona, updatePersonaDto);
    return this.guardar(persona);
  }

  async remove(id: string): Promise<void> {
    const persona = await this.findOne(id);
    try {
      await this.personaRepository.remove(persona);
    } catch (error) {
      if (this.codigoPg(error) === PG_FOREIGN_KEY_VIOLATION) {
        throw new ConflictException(
          'La persona tiene un usuario asociado y no puede eliminarse',
        );
      }
      throw error;
    }
  }

  private async guardar(persona: Persona): Promise<Persona> {
    try {
      return await this.personaRepository.save(persona);
    } catch (error) {
      if (this.codigoPg(error) === PG_UNIQUE_VIOLATION) {
        throw new ConflictException(
          'Ya existe una persona con esa identificación',
        );
      }
      throw error;
    }
  }

  private codigoPg(error: unknown): string | undefined {
    if (!(error instanceof QueryFailedError)) return undefined;
    return (error.driverError as { code?: string } | undefined)?.code;
  }
}
