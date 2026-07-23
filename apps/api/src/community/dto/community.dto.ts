import { Transform } from "class-transformer";
import { IsNotEmpty, IsString, MaxLength } from "class-validator";

const trim = ({ value }: { value: unknown }) => (typeof value === "string" ? value.trim() : value);

export class CreatePostDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(2000)
  @Transform(trim)
  body!: string;
}

export class CreateCommentDto {
  @IsString()
  @IsNotEmpty()
  @MaxLength(1000)
  @Transform(trim)
  body!: string;
}
