import { ConflictException, Injectable, UnauthorizedException } from "@nestjs/common";
import { JwtService } from "@nestjs/jwt";
import * as bcrypt from "bcryptjs";
import { PrismaService } from "@topwhales-op/core";

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwt: JwtService,
  ) {}

  async register(email: string, password: string, name: string) {
    const existing = await this.prisma.user.findUnique({ where: { email } });
    if (existing) throw new ConflictException("Email already registered");

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await this.prisma.user.create({ data: { email, passwordHash, name } });
    const workspace = await this.prisma.workspace.create({
      data: { name: `${name}'s Workspace`, ownerId: user.id },
    });
    await this.prisma.researchSchedule.create({
      data: { workspaceId: workspace.id, cadence: "WEEKLY", enabled: true },
    });

    return this.buildToken(user.id, workspace.id, email);
  }

  async login(email: string, password: string) {
    const user = await this.prisma.user.findUnique({
      where: { email },
      include: { workspace: true },
    });
    if (!user || !(await bcrypt.compare(password, user.passwordHash))) {
      throw new UnauthorizedException("Invalid credentials");
    }
    return this.buildToken(user.id, user.workspace!.id, email);
  }

  private buildToken(userId: string, workspaceId: string, email: string) {
    const accessToken = this.jwt.sign({ sub: userId, workspaceId, email });
    return { accessToken, userId, workspaceId };
  }
}
