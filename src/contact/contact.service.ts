import { HttpException, HttpStatus, Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource, MoreThan } from 'typeorm';
import { ContactMessage } from '../entities/index.js';
import { CONTACT_MAX_PER_HOUR, isBot, pagePath, type ContactDto } from './contact.logic.js';

@Injectable()
export class ContactService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  /** Stores a contact-form message. Bots get the same answer and nothing is stored. */
  async submit(input: ContactDto): Promise<void> {
    if (isBot(input)) return;
    const repo = this.db.getRepository(ContactMessage);
    const lastHour = await repo.countBy({ createdAt: MoreThan(new Date(Date.now() - 3_600_000)) });
    if (lastHour >= CONTACT_MAX_PER_HOUR) {
      throw new HttpException('Too many messages right now. Please try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }
    await repo.insert({
      name: input.name,
      email: input.email.toLowerCase(),
      topic: input.topic,
      message: input.message,
      page: pagePath(input.page),
    });
  }
}
