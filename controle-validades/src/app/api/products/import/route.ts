import { NextResponse } from 'next/server';
import { getSession } from '@/lib/auth';
import { prisma } from '@/lib/prisma';
import crypto from 'crypto';

export const maxDuration = 60;

interface ParsedRow {
  barcode: string;
  description: string;
  departmentName: string;
  expirationDate: Date | null;
  quantity: number;
}

function parseExpiration(expirationStr: string): Date | null {
  if (!expirationStr) return null;
  let expirationDate: Date | null = null;
  if (expirationStr.includes('/')) {
    const [day, month, year] = expirationStr.split('/');
    if (day && month && year) {
      const yyyy = year.length === 2 ? `20${year}` : year;
      expirationDate = new Date(`${yyyy}-${month.padStart(2, '0')}-${day.padStart(2, '0')}T00:00:00Z`);
    }
  } else if (expirationStr.includes('-')) {
    expirationDate = new Date(`${expirationStr}T00:00:00Z`);
  }
  return expirationDate && !isNaN(expirationDate.getTime()) ? expirationDate : null;
}

export async function POST(request: Request) {
  try {
    const session = await getSession();
    if (!session || !session.storeId) {
      return NextResponse.json({ error: 'Não autorizado' }, { status: 401 });
    }

    const storeId = session.storeId as string;

    const contentType = request.headers.get('content-type') || '';
    if (!contentType.includes('multipart/form-data')) {
      return NextResponse.json({ error: 'Formato inválido. Envie como multipart/form-data.' }, { status: 400 });
    }

    const formData = await request.formData();
    const file = formData.get('file') as File;

    if (!file) {
      return NextResponse.json({ error: 'Nenhum arquivo enviado' }, { status: 400 });
    }

    // Decodifica UTF-8 com fallback para ISO-8859-1 (padrão Excel Brasil)
    const buffer = Buffer.from(await file.arrayBuffer());
    let text = new TextDecoder('utf-8').decode(buffer);
    if (text.includes('\uFFFD')) {
      text = new TextDecoder('iso-8859-1').decode(buffer);
    }

    const lines = text
      .split(/\r?\n/)
      .map((l) => l.trim())
      .filter((l) => l.length > 0);

    if (lines.length === 0) {
      return NextResponse.json({ error: 'Arquivo vazio' }, { status: 400 });
    }

    const firstLine = lines[0];
    const separator = firstLine.includes(';') ? ';' : ',';

    let startIdx = 0;
    const lowerFirstLine = firstLine.toLowerCase();
    if (
      lowerFirstLine.includes('barras') ||
      lowerFirstLine.includes('cód') ||
      lowerFirstLine.includes('codigo') ||
      lowerFirstLine.includes('desc')
    ) {
      startIdx = 1;
    }

    const parsedRows: ParsedRow[] = [];
    const neededDeptNames = new Map<string, string>(); // lower -> original

    for (let i = startIdx; i < lines.length; i++) {
      const parts = lines[i].split(separator);
      const barcode = (parts[0] || '').trim().replace(/^"|"$/g, '');
      const description = (parts[1] || '').trim().replace(/^"|"$/g, '');
      const departmentName = (parts[2] || '').trim().replace(/^"|"$/g, '');
      const expirationStr = (parts[3] || '').trim().replace(/^"|"$/g, '');
      const quantityStr = (parts[4] || '').trim().replace(/^"|"$/g, '');

      if (!barcode || !description) continue;

      if (barcode.toUpperCase().includes('E+')) {
        return NextResponse.json(
          {
            error: `O código de barras "${barcode}" na linha ${i + 1} está no formato científico do Excel (ex: 7,89E+12). Formate a coluna de códigos como NÚMERO sem decimais no Excel antes de salvar o CSV.`,
          },
          { status: 400 }
        );
      }

      if (departmentName) {
        const key = departmentName.toLowerCase();
        if (!neededDeptNames.has(key)) {
          neededDeptNames.set(key, departmentName);
        }
      }

      parsedRows.push({
        barcode,
        description,
        departmentName,
        expirationDate: parseExpiration(expirationStr),
        quantity: parseInt(quantityStr, 10) || 1,
      });
    }

    if (parsedRows.length === 0) {
      return NextResponse.json({ error: 'Nenhum produto válido encontrado no arquivo CSV.' }, { status: 400 });
    }

    // 1. Carrega departamentos e produtos existentes em paralelo (apenas 2 consultas)
    const [existingDepts, existingProducts] = await Promise.all([
      prisma.department.findMany({
        where: { storeId },
        select: { id: true, name: true },
      }),
      prisma.product.findMany({
        where: { storeId },
        select: { id: true, barcode: true, description: true, departmentId: true },
      }),
    ]);

    const departmentCache = new Map<string, string>();
    existingDepts.forEach((d) => departmentCache.set(d.name.toLowerCase(), d.id));

    // 2. Cria todos os departamentos novos em um único lote
    const newDeptsToCreate: { id: string; name: string; storeId: string }[] = [];
    neededDeptNames.forEach((originalName, lowerKey) => {
      if (!departmentCache.has(lowerKey)) {
        const id = crypto.randomUUID();
        departmentCache.set(lowerKey, id);
        newDeptsToCreate.push({ id, name: originalName, storeId });
      }
    });

    if (newDeptsToCreate.length > 0) {
      await prisma.department.createMany({ data: newDeptsToCreate });
    }

    // 3. Mapeia produtos existentes por (barcode + description)
    const existingProductMap = new Map<string, { id: string; departmentId: string | null }>();
    existingProducts.forEach((p) => {
      existingProductMap.set(`${p.barcode}||${p.description}`, {
        id: p.id,
        departmentId: p.departmentId,
      });
    });

    const productsToCreate: {
      id: string;
      storeId: string;
      barcode: string;
      description: string;
      departmentId: string | null;
    }[] = [];
    const productsToUpdate: { id: string; departmentId: string | null }[] = [];
    const collectionsToCreate: {
      productId: string;
      storeId: string;
      expirationDate: Date;
      quantity: number;
      status: string;
    }[] = [];

    for (const row of parsedRows) {
      const departmentId = row.departmentName
        ? departmentCache.get(row.departmentName.toLowerCase()) || null
        : null;

      const key = `${row.barcode}||${row.description}`;
      const existing = existingProductMap.get(key);
      let productId: string;

      if (existing) {
        productId = existing.id;
        if (departmentId && existing.departmentId !== departmentId) {
          existing.departmentId = departmentId;
          productsToUpdate.push({ id: productId, departmentId });
        }
      } else {
        productId = crypto.randomUUID();
        existingProductMap.set(key, { id: productId, departmentId });
        productsToCreate.push({
          id: productId,
          storeId,
          barcode: row.barcode,
          description: row.description,
          departmentId,
        });
      }

      if (row.expirationDate) {
        collectionsToCreate.push({
          productId,
          storeId,
          expirationDate: row.expirationDate,
          quantity: row.quantity,
          status: 'pending',
        });
      }
    }

    // 4. Insere produtos novos em lotes de 500 (ultra rápido)
    const CHUNK_SIZE = 500;
    for (let i = 0; i < productsToCreate.length; i += CHUNK_SIZE) {
      await prisma.product.createMany({
        data: productsToCreate.slice(i, i + CHUNK_SIZE),
      });
    }

    // 5. Atualiza departamentos alterados (se houver) em blocos paralelos
    const UPDATE_BATCH = 50;
    for (let i = 0; i < productsToUpdate.length; i += UPDATE_BATCH) {
      const batch = productsToUpdate.slice(i, i + UPDATE_BATCH);
      await Promise.all(
        batch.map((item) =>
          prisma.product.update({
            where: { id: item.id },
            data: { departmentId: item.departmentId },
          })
        )
      );
    }

    // 6. Insere coletas de validade (se informadas no CSV) em lotes de 500
    for (let i = 0; i < collectionsToCreate.length; i += CHUNK_SIZE) {
      await prisma.collection.createMany({
        data: collectionsToCreate.slice(i, i + CHUNK_SIZE),
      });
    }

    return NextResponse.json({
      success: true,
      message: 'Importação concluída',
      count: parsedRows.length,
      created: productsToCreate.length,
      updated: productsToUpdate.length,
      collections: collectionsToCreate.length,
    });
  } catch (error: any) {
    console.error('Import error:', error);
    return NextResponse.json(
      { error: error.message || 'Erro interno ao importar produtos' },
      { status: 500 }
    );
  }
}
