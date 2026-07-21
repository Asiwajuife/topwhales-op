import { BadRequestException, Body, Controller, Get, NotFoundException, Param, Post, UseGuards } from "@nestjs/common";
import { IsInt, IsOptional, IsString, Length, Min } from "class-validator";
import { PaymentService, PrismaService } from "@topwhales-op/core";
import { JwtAuthGuard } from "@/auth/guards/jwt-auth.guard";
import { CurrentUser, AuthUser } from "@/auth/decorators/current-user.decorator";

class CreatePaymentRequestDto {
  @IsInt()
  @Min(100)
  amountCents!: number;

  @IsOptional()
  @IsString()
  @Length(3, 3)
  currency?: string;
}

@UseGuards(JwtAuthGuard)
@Controller()
export class PaymentsController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly payments: PaymentService,
  ) {}

  @Get("payments/config")
  config() {
    return { enabled: this.payments.enabled };
  }

  @Get("opportunities/:id/payment-request")
  async get(@Param("id") id: string, @CurrentUser() user: AuthUser) {
    const opportunity = await this.prisma.opportunity.findFirst({
      where: { id, workspaceId: user.workspaceId },
      include: { servicePackage: { include: { paymentRequest: true } } },
    });
    if (!opportunity) throw new NotFoundException();
    return opportunity.servicePackage?.paymentRequest ?? null;
  }

  @Post("opportunities/:id/payment-request")
  async create(@Param("id") id: string, @Body() body: CreatePaymentRequestDto, @CurrentUser() user: AuthUser) {
    if (!this.payments.enabled) {
      throw new BadRequestException("Stripe is not configured");
    }

    const opportunity = await this.prisma.opportunity.findFirst({
      where: { id, workspaceId: user.workspaceId },
      include: { servicePackage: true },
    });
    if (!opportunity) throw new NotFoundException();
    if (!opportunity.servicePackage) {
      throw new BadRequestException("This opportunity doesn't have a service package yet");
    }

    return this.payments.createPaymentRequest(
      opportunity.servicePackage.id,
      opportunity.servicePackage.name,
      body.amountCents,
      body.currency ?? "usd",
    );
  }
}
