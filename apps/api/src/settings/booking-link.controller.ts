import { Body, Controller, Get, Put, UseGuards } from "@nestjs/common";
import { IsString, IsUrl, ValidateIf } from "class-validator";
import { PrismaService } from "@topwhales-op/core";
import { JwtAuthGuard } from "@/auth/guards/jwt-auth.guard";
import { CurrentUser, AuthUser } from "@/auth/decorators/current-user.decorator";

class UpdateBookingLinkDto {
  @IsString()
  @ValidateIf((o) => o.bookingLinkUrl !== "")
  @IsUrl({ require_protocol: true })
  bookingLinkUrl!: string;
}

@UseGuards(JwtAuthGuard)
@Controller("settings/booking-link")
export class BookingLinkController {
  constructor(private readonly prisma: PrismaService) {}

  @Get()
  async get(@CurrentUser() user: AuthUser) {
    const workspace = await this.prisma.workspace.findUnique({ where: { id: user.workspaceId } });
    return { bookingLinkUrl: workspace?.bookingLinkUrl ?? null };
  }

  @Put()
  async update(@Body() body: UpdateBookingLinkDto, @CurrentUser() user: AuthUser) {
    const workspace = await this.prisma.workspace.update({
      where: { id: user.workspaceId },
      data: { bookingLinkUrl: body.bookingLinkUrl || null },
    });
    return { bookingLinkUrl: workspace.bookingLinkUrl };
  }
}
