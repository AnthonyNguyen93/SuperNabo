import {NextRequest,NextResponse} from 'next/server';
import {accessConfig,previewMode,signSession,verifyPassword,SESSION_SECONDS} from '@/lib/server/notebookAuth';
import {allowLogin} from '@/lib/server/notebookCloud';
import {apiError,authorizedFamily,boundedJson,sameOrigin,sessionName} from '@/lib/server/notebookHttp';
export const runtime = 'nodejs';
export const dynamic = 'force-dynamic';
export async function GET(request:NextRequest) {
  try {return authorizedFamily(request) ? NextResponse.json({authenticated:true},{headers:{'Cache-Control':'no-store'}}) : apiError(401,'LOGIN_REQUIRED','Nhập mật khẩu đồng bộ.');}
  catch {return apiError(503,'NOT_CONFIGURED','Chưa cấu hình mật khẩu đồng bộ trên server. Dữ liệu thiết bị vẫn giữ nguyên.');}
}
export async function POST(request:NextRequest) {
  if (!sameOrigin(request)) return apiError(403,'ORIGIN_REJECTED','Yêu cầu không hợp lệ.');
  try {
    const config = accessConfig();
    if (!await allowLogin(config.family)) return apiError(429,'TOO_MANY_ATTEMPTS','Thử lại sau 15 phút.');
    let body;
    try {body = await boundedJson(request,2000);} catch {return apiError(400,'INVALID_INPUT','Yêu cầu không hợp lệ.');}
    if (body.family !== config.family || !verifyPassword(body.password,config)) return apiError(401,'INVALID_PASSWORD','Mật khẩu hoặc mã gia đình chưa đúng.');
    const response = NextResponse.json({authenticated:true},{headers:{'Cache-Control':'no-store'}});
    response.cookies.set(sessionName(),signSession(config),{httpOnly:true,secure:!previewMode() && process.env.NODE_ENV==='production',sameSite:'strict',path:'/api/notebook',maxAge:SESSION_SECONDS});
    return response;
  } catch {return apiError(503,'UNAVAILABLE','Chưa kết nối được dịch vụ đồng bộ. Dữ liệu thiết bị vẫn giữ nguyên.');}
}
export async function DELETE(request:NextRequest) {
  if (!sameOrigin(request)) return apiError(403,'ORIGIN_REJECTED','Yêu cầu không hợp lệ.');
  const response = NextResponse.json({authenticated:false},{headers:{'Cache-Control':'no-store'}});
  response.cookies.set(sessionName(),'',{httpOnly:true,sameSite:'strict',path:'/api/notebook',maxAge:0});
  return response;
}

