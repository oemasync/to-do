import { NextResponse } from "next/server";
import { prisma } from "@/lib/prisma";

interface ImportThing {
  id: string;
  name: string;
  color: string;
  createdAt?: string;
}

interface ImportTodo {
  id: string;
  thingId: string;
  note: string;
  completed: boolean;
  priority: string;
  createdAt?: string;
  completedAt?: string | null;
}

interface ImportLog {
  id?: string;
  action: string;
  entityType: string;
  entityId: string;
  entityName: string;
  thingId?: string;
  thingName?: string;
  timestamp?: string;
}

function toDate(value?: string | null): Date {
  return value ? new Date(value) : new Date();
}

async function importThings(things: ImportThing[]): Promise<Map<string, string>> {
  const idMap = new Map<string, string>();
  for (const oldThing of things) {
    const thing = await prisma.thing.create({
      data: {
        name: oldThing.name,
        color: oldThing.color || "#3b82f6",
        createdAt: toDate(oldThing.createdAt),
      },
    });
    idMap.set(oldThing.id, thing.id);
  }
  return idMap;
}

async function importTodos(
  todos: ImportTodo[],
  idMap: Map<string, string>,
): Promise<void> {
  for (const oldTodo of todos) {
    const newThingId = idMap.get(oldTodo.thingId);
    if (!newThingId) continue;
    await prisma.todo.create({
      data: {
        id: oldTodo.id,
        thingId: newThingId,
        note: oldTodo.note,
        completed: oldTodo.completed,
        priority: oldTodo.priority || "medium",
        createdAt: toDate(oldTodo.createdAt),
        completedAt: oldTodo.completedAt ? new Date(oldTodo.completedAt) : null,
      },
    });
  }
}

async function importLogs(logs: unknown, idMap: Map<string, string>): Promise<void> {
  if (!Array.isArray(logs)) return;
  for (const oldLog of logs as ImportLog[]) {
    const newThingId = oldLog.thingId ? idMap.get(oldLog.thingId) : null;
    await prisma.activityLog.create({
      data: {
        action: oldLog.action,
        entityType: oldLog.entityType,
        entityId: oldLog.entityId,
        entityName: oldLog.entityName,
        thingId: newThingId,
        thingName: oldLog.thingName,
        timestamp: toDate(oldLog.timestamp),
      },
    });
  }
}

export async function POST(request: Request) {
  try {
    const body = await request.json();

    // Validate basic structure
    if (!body.things || !body.todos) {
      return NextResponse.json(
        { success: false, error: "Invalid format: missing things or todos" },
        { status: 400 },
      );
    }

    // Clear existing data
    await prisma.activityLog.deleteMany();
    await prisma.todo.deleteMany();
    await prisma.thing.deleteMany();

    const idMap = await importThings(body.things as ImportThing[]);
    await importTodos(body.todos as ImportTodo[], idMap);
    await importLogs(body.logs, idMap);

    const thingsCount = await prisma.thing.count();
    const todosCount = await prisma.todo.count();
    const logsCount = await prisma.activityLog.count();

    return NextResponse.json({
      success: true,
      message: `Imported ${thingsCount} things, ${todosCount} todos, ${logsCount} logs`,
    });
  } catch (error) {
    console.error("Import failed:", error);
    return NextResponse.json(
      { success: false, error: "Import failed: " + (error as Error).message },
      { status: 500 },
    );
  }
}
