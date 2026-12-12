import {previewMode} from '@/lib/server/notebookAuth';
import {NextRequest,NextResponse} from 'next/server';
import {ResourceKind,validateResource} from '@/lib/utils/notebookSync';
import {getResource,putResource,RevisionConflict} from '@/lib/server/notebookCloud';
import {apiError,resourceFamily,boundedJson,sameOrigin} from '@/lib/server/notebookHttp';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
function kindOf(request:NextRequest):ResourceKind|null {
  const kind = request.nextUrl.pathname.split('/').pop();
  return kind === 'profiles' || kind === 'notebook' ? kind : null;
}
export async function GET(request:NextRequest) {
  try {
    const kind = kindOf(request);if (!kind) return apiError(404,'NOT_FOUND','Không tìm thấy.');
    const family = resourceFamily(request);
    if (!family) return previewMode() ? apiError(400,'INVALID_FAMILY','Phạm vi preview chưa hợp lệ.') :
      apiError(403,'FAMILY_FORBIDDEN','Không có quyền truy cập gia đình này.');
    // Client poll gửi revision đang giữ (?rev=): khớp thì trả gọn
    // {unchanged:true} thay vì cả cục sổ máy.
    const revParam = request.nextUrl.searchParams.get('rev');
    const knownRevision = revParam !== null && /^\d{1,15}$/.test(revParam) ? Number(revParam) : null;
    return NextResponse.json(await getResource(family,kind,knownRevision),{headers:{'Cache-Control':'no-store'}});
  } catch {return apiError(503,'UNAVAILABLE','Chưa đọc được cloud. Giữ nguyên bản trên thiết bị.');}
}
export async function PUT(request:NextRequest) {
  if (!sameOrigin(request)) return apiError(403,'ORIGIN_REJECTED','Yêu cầu không hợp lệ.');
  try {
    const kind = kindOf(request);if (!kind) return apiError(404,'NOT_FOUND','Không tìm thấy.');
    const family = resourceFamily(request);
    if (!family) return previewMode() ? apiError(400,'INVALID_FAMILY','Phạm vi preview chưa hợp lệ.') :
      apiError(403,'FAMILY_FORBIDDEN','Không có quyền truy cập gia đình này.');
    let body,data;
    try {
      body = await boundedJson(request,600000);
      if (!body || !Number.isSafeInteger(body.revision) || body.revision < 0 || body.revision >= Number.MAX_SAFE_INTEGER) throw Error();
      data = validateResource(kind,body.data);
    } catch {return apiError(400,'INVALID_INPUT','Thông tin chưa hợp lệ; chưa thay đổi dữ liệu cloud.');}
    return NextResponse.json(await putResource(family,kind,body.revision,data),{headers:{'Cache-Control':'no-store'}});
  } catch (error) {
    if (error instanceof RevisionConflict) return apiError(409,'REVISION_CONFLICT','Thiết bị khác vừa cập nhật. Đọc lại trước khi lưu.');
    return apiError(503,'UNAVAILABLE','Chưa lưu được cloud. Bản trên thiết bị vẫn giữ nguyên.');
  }
}

