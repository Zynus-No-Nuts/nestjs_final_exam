import { Test, TestingModule } from '@nestjs/testing';
import { AppController } from './app.controller.js';
import { AppService } from './app.service.js';
import { PrismaService } from './prisma/prisma.service.js';

describe('AppController', () => {
  let appController: AppController;
  let queryRaw: ReturnType<typeof vi.fn>;

  beforeEach(async () => {
    queryRaw = vi.fn().mockResolvedValue([{ '?column?': 1 }]);
    const app: TestingModule = await Test.createTestingModule({
      controllers: [AppController],
      providers: [
        AppService,
        {
          provide: PrismaService,
          useValue: { $queryRaw: queryRaw },
        },
      ],
    }).compile();

    appController = app.get<AppController>(AppController);
  });

  it('should return "Hello World!"', () => {
    expect(appController.getHello()).toBe('Hello World!');
  });

  it('reports health status ok when DB responds and degraded when DB throws', async () => {
    const healthy = await appController.health();
    expect(healthy.status).toBe('ok');
    expect(healthy.database).toBe('up');

    queryRaw.mockRejectedValueOnce(new Error('Connection refused'));
    const degraded = await appController.health();
    expect(degraded.status).toBe('degraded');
    expect(degraded.database).toBe('down');
  });
});
