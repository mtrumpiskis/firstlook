import { Body, Controller, HttpCode, Post } from '@nestjs/common';
import { Throttle } from '@nestjs/throttler';
import { CONTACT_LIMIT } from '../throttle.js';
import { contactSchema, type ContactDto } from './contact.logic.js';
import { ContactService } from './contact.service.js';

@Controller('api')
export class ContactController {
  constructor(private readonly contact: ContactService) {}

  /** The website's contact form. Messages are read with the admin MCP tools. */
  @Throttle(CONTACT_LIMIT)
  @Post('contact')
  @HttpCode(201)
  async send(@Body({ schema: contactSchema }) body: ContactDto) {
    await this.contact.submit(body);
    return { ok: true };
  }
}
