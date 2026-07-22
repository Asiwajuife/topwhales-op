import { Type } from "class-transformer";
import { ArrayMaxSize, IsArray, IsIn, IsString, MaxLength, MinLength, ValidateNested } from "class-validator";

class ChatMessageDto {
  @IsIn(["user", "assistant"])
  role!: "user" | "assistant";

  @IsString()
  @MaxLength(4000)
  content!: string;
}

export class OpportunityChatDto {
  @IsString()
  @MinLength(1)
  @MaxLength(2000)
  question!: string;

  // Caller-supplied prior turns — never persisted server-side, so bounding it here is the only
  // guard against an unbounded/expensive prompt.
  @IsArray()
  @ArrayMaxSize(40)
  @ValidateNested({ each: true })
  @Type(() => ChatMessageDto)
  history!: ChatMessageDto[];
}
