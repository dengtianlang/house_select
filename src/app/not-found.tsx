import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

export default function NotFoundPage() {
  return (
    <div className="mx-auto max-w-xl p-6 pb-24 lg:pb-8">
      <Card>
        <CardHeader>
          <CardTitle>页面或板块不存在</CardTitle>
        </CardHeader>
        <CardContent className="space-y-3 text-sm text-muted-foreground">
          <p>请检查链接，或返回看板重新选择板块。</p>
          <Button asChild size="sm" variant="outline">
            <Link href="/">
              <ArrowLeft className="size-4" />
              返回看板
            </Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
