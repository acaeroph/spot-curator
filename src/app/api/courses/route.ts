import { NextRequest, NextResponse } from "next/server";
import { addCourse, deleteCourse, getCourses } from "@/lib/store";
import type { Course } from "@/types";

export async function GET() {
  const courses = await getCourses();
  return NextResponse.json({ courses });
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const course: Course = {
      id: body.id || `course-${Date.now()}`,
      title: String(body.title || "").trim(),
      city: String(body.city || "").trim(),
      country: String(body.country || "").trim(),
      description: String(body.description || "").trim(),
      duration: String(body.duration || "약 4시간").trim(),
      spotIds: Array.isArray(body.spotIds) ? body.spotIds.map(String) : [],
      createdAt: new Date().toISOString(),
    };

    if (!course.title || course.spotIds.length < 2) {
      return NextResponse.json(
        { error: "코스 이름과 최소 2개 이상의 스팟이 필요합니다." },
        { status: 400 }
      );
    }

    const created = await addCourse(course);
    return NextResponse.json({ course: created }, { status: 201 });
  } catch {
    return NextResponse.json({ error: "코스 생성 요청이 올바르지 않습니다." }, { status: 400 });
  }
}

export async function DELETE(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const id = searchParams.get("id");
  if (!id) {
    return NextResponse.json({ error: "id가 필요합니다." }, { status: 400 });
  }
  const removed = await deleteCourse(id);
  if (!removed) {
    return NextResponse.json({ error: "해당 코스를 찾을 수 없습니다." }, { status: 404 });
  }
  return NextResponse.json({ deleted: true });
}
