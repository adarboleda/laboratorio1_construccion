import { CodigoService } from './codigo.service';
import { ConfigService } from '@nestjs/config';

describe('CodigoService - pruebas unitarias', () => {
  const service = new CodigoService({
    getOrThrow: () => 'semilla-solo-de-pruebas-con-suficiente-longitud',
  } as unknown as ConfigService);

  it('U01 genera un código de seis dígitos', () => {
    expect(service.generar()).toMatch(/^\d{6}$/);
  });

  it('U02 nunca almacena el código en texto plano', () => {
    const resumen = service.resumen('123456');
    expect(resumen).toMatch(/^[a-f0-9]{64}$/);
    expect(resumen).not.toBe('123456');
  });

  it('U03 distingue un código correcto de otro incorrecto', () => {
    const resumen = service.resumen('123456');
    expect(service.coincide('123456', resumen)).toBe(true);
    expect(service.coincide('999999', resumen)).toBe(false);
  });
});
