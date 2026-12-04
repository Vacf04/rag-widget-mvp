import {
  Controller,
  Delete,
  Get,
  HttpCode,
  HttpStatus,
  Param,
  ParseUUIDPipe,
  Post,
  UploadedFiles,
  UseInterceptors,
} from '@nestjs/common';
import type { ApiResponse } from '../../common/interfaces/api-response.interface.js';
import { ApiResponseUtil } from '../../common/utils/response.util.js';
import { CurrentTenant } from '../auth/decorators/current-tenant.decorator.js';
import type { AuthenticatedTenant } from '../auth/interfaces/auth.interface.js';
import { DocumentsService } from './documents.service.js';
import { DocumentUploadInterceptor } from './interceptors/document-upload.interceptor.js';
import type {
  DocumentView,
  UploadedDocumentFile,
} from './interfaces/document.interface.js';

@Controller('documents')
export class DocumentsController {
  constructor(private readonly documentsService: DocumentsService) {}

  @Post()
  @HttpCode(HttpStatus.CREATED)
  @UseInterceptors(DocumentUploadInterceptor)
  async upload(
    @CurrentTenant() tenant: AuthenticatedTenant,
    @UploadedFiles() files: UploadedDocumentFile[] = [],
  ): Promise<ApiResponse<DocumentView[]>> {
    const data = await this.documentsService.upload(tenant.id, files);
    return ApiResponseUtil.success(
      data,
      'Documentos enviados para processamento.',
      HttpStatus.CREATED,
    );
  }

  @Get()
  @HttpCode(HttpStatus.OK)
  async list(
    @CurrentTenant() tenant: AuthenticatedTenant,
  ): Promise<ApiResponse<DocumentView[]>> {
    const data = await this.documentsService.list(tenant.id);
    return ApiResponseUtil.success(
      data,
      'Documentos recuperados com sucesso.',
      HttpStatus.OK,
    );
  }

  @Delete(':id')
  @HttpCode(HttpStatus.OK)
  async remove(
    @CurrentTenant() tenant: AuthenticatedTenant,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ApiResponse<null>> {
    await this.documentsService.remove(tenant.id, id);
    return ApiResponseUtil.success(
      null,
      'Documento excluído com sucesso.',
      HttpStatus.OK,
    );
  }

  @Post(':id/reprocess')
  @HttpCode(HttpStatus.OK)
  async reprocess(
    @CurrentTenant() tenant: AuthenticatedTenant,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ApiResponse<DocumentView>> {
    const data = await this.documentsService.reprocess(tenant.id, id);
    return ApiResponseUtil.success(
      data,
      'Documento reenfileirado para processamento.',
      HttpStatus.OK,
    );
  }
}
