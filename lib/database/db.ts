import { PrismaClient } from '@prisma/client';
import path from 'node:path';
import { NodeSqliteAdapter } from './sqlite-adapter';
const globalDb = globalThis as unknown as { prisma?: PrismaClient };
const dbUrl=process.env.DATABASE_URL || 'file:./dev.db';
if(!dbUrl.startsWith('file:'))throw new Error('Local SQLite requires a file: DATABASE_URL. Configure a PostgreSQL adapter before changing providers.');
export const db = globalDb.prisma ?? new PrismaClient({adapter:new NodeSqliteAdapter(path.resolve(process.cwd(),'prisma',dbUrl.slice(5)))});
if (process.env.NODE_ENV !== 'production') globalDb.prisma = db;
