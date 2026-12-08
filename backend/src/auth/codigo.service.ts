import { createHmac, randomInt, timingSafeEqual } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';

const FORMATO_CODIGO = /^\d{6}$/;
const FORMATO_RESUMEN = /^[a-f0-9]{64}$/;
const TOTAL_CODIGOS = 1_000_000;

@Injectable()
export class CodigoService {
  private readonly clave: string;

  // Se lee al construir para fallar en el arranque si falta la clave.
  constructor(config: ConfigService) {
    this.clave = config.getOrThrow<string>('OTP_PEPPER');
  }

  generar(): string {
    return randomInt(0, TOTAL_CODIGOS).toString().padStart(6, '0');
  }

  // HMAC con una clave del servidor: la base nunca guarda el código en claro.
  resumen(codigo: string): string {
    return createHmac('sha256', this.clave).update(codigo).digest('hex');
  }

  coincide(codigo: string, resumen: string): boolean {
    if (!FORMATO_CODIGO.test(codigo) || !FORMATO_RESUMEN.test(resumen)) {
      return false;
    }
    return timingSafeEqual(
      Buffer.from(this.resumen(codigo), 'hex'),
      Buffer.from(resumen, 'hex'),
    );
  }
}
